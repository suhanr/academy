import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getLearningMap, getPreviewMap, listMyCourses } from "@/server/portal/map";
import { makeUser, resetDb } from "../helpers/db";

let student: { id: string };
const viewer = () => ({ id: student.id, role: "STUDENT" as const });

beforeEach(async () => {
  await resetDb();
  student = await makeUser();
});

/** A course with the given number of lessons per module; returns the lesson ids in course order. */
async function build(shape: number[], over: { title?: string; sequential?: boolean; free?: number[] } = {}) {
  const course = await db.course.create({
    data: { slug: `c-${Math.random().toString(36).slice(2, 9)}`, title: over.title ?? "Course", summary: "s", description: "d", priceBdt: 1500, status: "PUBLISHED", sequential: over.sequential ?? true },
  });
  const ids: string[] = [];
  let n = 0;
  for (const [mi, count] of shape.entries()) {
    const mod = await db.module.create({ data: { courseId: course.id, title: `M${mi + 1}`, subtitle: `sub ${mi + 1}`, position: mi + 1 } });
    for (let li = 0; li < count; li++) {
      n += 1;
      const lesson = await db.lesson.create({ data: { moduleId: mod.id, title: `L${n}`, position: li + 1, durationSec: 540, isFreePreview: over.free?.includes(n) ?? false } });
      ids.push(lesson.id);
    }
  }
  return { course, ids };
}
const enroll = (courseId: string, createdAt?: Date) => db.enrollment.create({ data: { userId: student.id, courseId, source: "ADMIN", createdAt } });
const finish = (lessonId: string) => db.lessonProgress.create({ data: { userId: student.id, lessonId, completedAt: new Date() } });

describe("getLearningMap", () => {
  it("is null for a course the student is not in", async () => {
    const { course } = await build([1]);
    expect(await getLearningMap(viewer(), course.id)).toBeNull();
    expect(await getLearningMap(viewer(), "nope")).toBeNull();
  });

  it("gives every lesson its state, and points at the first lesson not done yet", async () => {
    const { course, ids } = await build([2, 3], { free: [5] });
    await enroll(course.id);
    await finish(ids[0]);
    await finish(ids[1]);
    await finish(ids[2]);
    const map = (await getLearningMap(viewer(), course.id))!;
    expect(map).toMatchObject({ slug: course.slug, total: 5, completed: 3, finished: false });
    expect(map.modules.map((m) => [m.title, m.subtitle, m.state])).toEqual([["M1", "sub 1", "done"], ["M2", "sub 2", "now"]]);
    expect(map.modules[1].lessons.map((l) => [l.title, l.state, l.minutes])).toEqual([["L3", "done", 9], ["L4", "now", 9], ["L5", "open", 9]]);
    expect(map.next).toMatchObject({ id: ids[3], title: "L4", module: 2, lesson: 2, minutes: 9, minutesLeft: null, videoDone: false, percent: 0 });
  });

  it("locks later lessons only in a sequential course, and never for an admin", async () => {
    const { course } = await build([3]);
    await enroll(course.id);
    const states = async (role: "STUDENT" | "ADMIN") => (await getLearningMap({ id: student.id, role }, course.id))!.modules[0].lessons.map((l) => l.state);
    expect(await states("STUDENT")).toEqual(["now", "locked", "locked"]);
    expect(await states("ADMIN")).toEqual(["now", "open", "open"]);
    await db.course.update({ where: { id: course.id }, data: { sequential: false } });
    expect(await states("STUDENT")).toEqual(["now", "open", "open"]);
  });

  it("counts the minutes left from the saved place in a ready video", async () => {
    const { course, ids } = await build([1]);
    await enroll(course.id);
    await db.video.create({ data: { lessonId: ids[0], status: "READY", originalName: "a.mp4", sizeBytes: 1, keyHex: "00", durationSec: 500 } });
    const next = async () => (await getLearningMap(viewer(), course.id))!.next!;
    expect(await next()).toMatchObject({ minutesLeft: null, percent: 0, minutes: 8 });
    await db.lessonProgress.create({ data: { userId: student.id, lessonId: ids[0], positionSec: 280, watchedSec: 280 } });
    expect(await next()).toMatchObject({ minutesLeft: 4, percent: 56, videoDone: false });
    // Dragged to the end: 80% of the 500 seconds have to be watched, 2 were.
    await db.lessonProgress.updateMany({ data: { positionSec: 495, watchedSec: 2 } });
    expect(await next()).toMatchObject({ minutesLeft: 7, percent: 20, videoDone: false });
    // Watched, and nothing else to do: no word about a task that is not there.
    await db.lessonProgress.updateMany({ data: { watchedSec: 450 } });
    expect(await next()).toMatchObject({ minutesLeft: null, percent: 100, videoDone: false });
    await db.quiz.create({ data: { lessonId: ids[0], questions: { create: { text: "?", options: ["a", "b"], correctIndex: 0, position: 1 } } } });
    expect(await next()).toMatchObject({ minutesLeft: null, percent: 100, videoDone: true });
    // A video that is still being prepared has no place to go back to.
    await db.video.updateMany({ data: { status: "PROCESSING" } });
    expect(await next()).toMatchObject({ minutesLeft: null, percent: 0, videoDone: false });
  });

  it("knows a finished course, a course without lessons and an empty module", async () => {
    const { course, ids } = await build([1, 0]);
    await enroll(course.id);
    await finish(ids[0]);
    const map = (await getLearningMap(viewer(), course.id))!;
    expect(map).toMatchObject({ finished: true, next: null });
    expect(map.modules.map((m) => m.state)).toEqual(["done", "wait"]);

    const empty = await build([0]);
    await enroll(empty.course.id);
    expect(await getLearningMap(viewer(), empty.course.id)).toMatchObject({ total: 0, finished: false, next: null });
  });
});

describe("getPreviewMap", () => {
  it("shows a published course with only its free lessons open", async () => {
    const { course, ids } = await build([2, 1], { free: [2, 3] });
    const map = (await getPreviewMap(course.slug))!;
    expect(map.modules.flatMap((m) => m.lessons.map((l) => l.state))).toEqual(["locked", "now", "open"]);
    expect(map.next).toMatchObject({ id: ids[1], module: 1, lesson: 2 });
    await db.course.update({ where: { id: course.id }, data: { status: "DRAFT" } });
    expect(await getPreviewMap(course.slug)).toBeNull();
  });
});

describe("listMyCourses", () => {
  it("puts the course the student worked on last first, untouched ones after, newest first", async () => {
    const a = await build([1], { title: "A" });
    const b = await build([1], { title: "B" });
    const c = await build([1], { title: "C" });
    const other = await build([1], { title: "Other" });
    await enroll(a.course.id, new Date("2026-01-01"));
    await enroll(b.course.id, new Date("2026-01-02"));
    await enroll(c.course.id, new Date("2026-01-03"));
    expect((await listMyCourses(student.id)).map((x) => x.title)).toEqual(["C", "B", "A"]);
    await finish(b.ids[0]);
    await finish(a.ids[0]);
    await finish(other.ids[0]);
    expect((await listMyCourses(student.id)).map((x) => x.title)).toEqual(["A", "B", "C"]);
  });
});
