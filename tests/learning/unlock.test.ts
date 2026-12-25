import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { requireLessonAccess } from "@/server/learning/access";
import { getLearnCourse, resumeLessonId } from "@/server/learning/queries";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let student: { id: string; role: "STUDENT" };
let admin: { id: string; role: "ADMIN" };
let courseId: string;
let slug: string;
let moduleId: string;
let ids: string[];

beforeEach(async () => {
  await resetDb();
  student = { id: (await makeUser()).id, role: "STUDENT" };
  admin = { id: (await makeUser({ role: "ADMIN" })).id, role: "ADMIN" };
  const course = await makeCourse({ status: "PUBLISHED", lessons: 4 });
  courseId = course.id;
  slug = course.slug;
  const lessons = await db.lesson.findMany({ where: { module: { courseId } }, orderBy: { position: "asc" }, select: { id: true, moduleId: true } });
  ids = lessons.map((l) => l.id);
  moduleId = lessons[0]!.moduleId;
  await db.enrollment.create({ data: { userId: student.id, courseId, source: "ADMIN" } });
});

const done = (i: number) => db.lessonProgress.create({ data: { userId: student.id, lessonId: ids[i]!, completedAt: new Date() } });
const states = async () => (await getLearnCourse(student, slug))!.modules.flatMap((m) => m.lessons.map((l) => l.state));
const open = (id: string) => expect(requireLessonAccess(student, id)).resolves.toMatchObject({ lessonId: id });
const locked = (id: string) => expect(requireLessonAccess(student, id)).rejects.toMatchObject({ code: "LOCKED" });

describe("unlocking in a sequential course", () => {
  it("opens the first lesson only, then one more after each finished one", async () => {
    await open(ids[0]!);
    await locked(ids[1]!);
    await done(0);
    await open(ids[0]!);
    await open(ids[1]!);
    await locked(ids[2]!);
    expect(await states()).toEqual(["done", "open", "locked", "locked"]);
  });

  it("another student's progress opens nothing", async () => {
    const other = await makeUser();
    await db.lessonProgress.create({ data: { userId: other.id, lessonId: ids[0]!, completedAt: new Date() } });
    await locked(ids[1]!);
  });

  it("lets admins and free-preview lessons through, and a course without the order", async () => {
    await expect(requireLessonAccess(admin, ids[3]!)).resolves.toMatchObject({ courseId });
    expect((await getLearnCourse(admin, slug))!.modules[0]!.lessons.every((l) => l.state === "open")).toBe(true);
    await db.lesson.update({ where: { id: ids[2]! }, data: { isFreePreview: true } });
    await open(ids[2]!);
    await locked(ids[3]!);
    await db.course.update({ where: { id: courseId }, data: { sequential: false } });
    await open(ids[3]!);
  });

  it("still hides the lesson from people who are not enrolled", async () => {
    const outsider = { id: (await makeUser()).id, role: "STUDENT" as const };
    await expect(requireLessonAccess(outsider, ids[1]!)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("the trainer changes the course while students are on it", () => {
  it("a lesson added before the student's place has to be done first; finished lessons stay open", async () => {
    await done(0);
    await done(1);
    const added = await db.lesson.create({ data: { moduleId, title: "New first", position: 0 } });
    await open(ids[0]!);
    await open(ids[1]!);
    await locked(ids[2]!);
    await open(added.id);
    expect((await getLearnCourse(student, slug))!.currentId).toBe(added.id);
    await db.lessonProgress.create({ data: { userId: student.id, lessonId: added.id, completedAt: new Date() } });
    await open(ids[2]!);
  });

  it("reordering follows the new order", async () => {
    await done(0);
    await db.lesson.update({ where: { id: ids[3]! }, data: { position: 0 } });
    await open(ids[3]!);
    await locked(ids[1]!);
  });

  it("deleting the lesson that was in the way opens the next one", async () => {
    await locked(ids[1]!);
    await db.lesson.delete({ where: { id: ids[0]! } });
    await open(ids[1]!);
    await expect(requireLessonAccess(student, ids[0]!)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("orders lessons by their module first", async () => {
    const first = await db.module.create({ data: { courseId, title: "Before", position: 0 } });
    await done(0);
    await db.lesson.update({ where: { id: ids[2]! }, data: { moduleId: first.id, position: 9 } });
    await open(ids[2]!);
    await locked(ids[1]!);
    const course = (await getLearnCourse(student, slug))!;
    expect(course.modules.map((m) => m.lessons.map((l) => l.state))).toEqual([["open"], ["done", "locked", "locked"]]);
    expect(resumeLessonId(course)).toBe(ids[2]!);
  });
});
