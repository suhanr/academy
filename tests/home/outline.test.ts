import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getCourseOutline } from "@/server/home/outline";
import { makeCourse, resetDb } from "../helpers/db";

beforeEach(resetDb);

const lessonsOf = (courseId: string) => db.lesson.findMany({ where: { module: { courseId } }, orderBy: { position: "asc" } });

describe("getCourseOutline", () => {
  it("lists modules and lessons in order and never carries content", async () => {
    const course = await makeCourse({ status: "PUBLISHED", lessons: 2 });
    const [first] = await lessonsOf(course.id);
    await db.lesson.update({ where: { id: first.id }, data: { body: "secret text", description: "secret too", durationSec: 60 } });
    await db.module.create({ data: { courseId: course.id, title: "Second", subtitle: "words", position: 2, lessons: { create: { title: "L3", position: 1 } } } });

    const outline = await getCourseOutline(course.id);
    expect(outline.modules.map((m) => [m.title, m.subtitle, m.lessons.map((l) => l.title)])).toEqual([
      ["Module 1", "", ["Lesson 1", "Lesson 2"]],
      ["Second", "words", ["L3"]],
    ]);
    expect(outline.lessonCount).toBe(3);
    expect(outline.modules[0].lessons[0]).toEqual({ id: first.id, title: "Lesson 1", durationSec: 60, free: false, kind: "TEXT" });
    expect(JSON.stringify(outline)).not.toContain("secret");
  });

  it("is empty for a draft and leaves out modules without lessons", async () => {
    const draft = await makeCourse({ status: "DRAFT" });
    expect((await getCourseOutline(draft.id)).modules).toEqual([]);
    const course = await makeCourse({ status: "PUBLISHED", lessons: 1 });
    await db.module.create({ data: { courseId: course.id, title: "Empty", position: 2 } });
    expect((await getCourseOutline(course.id)).modules).toHaveLength(1);
  });

  it("collects the free lessons in course order and counts practices", async () => {
    const course = await makeCourse({ status: "PUBLISHED", lessons: 3 });
    const [, b, c] = await lessonsOf(course.id);
    await db.lesson.updateMany({ where: { id: { in: [b.id, c.id] } }, data: { isFreePreview: true } });
    await db.practice.create({ data: { lessonId: c.id, kind: "ORDER", title: "P", data: {} } });
    const outline = await getCourseOutline(course.id);
    expect(outline.free.map((l) => l.id)).toEqual([b.id, c.id]);
    expect(outline.practiceCount).toBe(1);
  });

  it("names the opening block, skipping a video that is not ready", async () => {
    const course = await makeCourse({ status: "PUBLISHED", lessons: 3 });
    const [a, b, c] = await lessonsOf(course.id);
    await db.lesson.update({ where: { id: a.id }, data: { blocks: ["VIDEO", "QUIZ"] } });
    await db.lesson.update({ where: { id: b.id }, data: { blocks: ["VIDEO", "QUIZ"] } });
    await db.lesson.update({ where: { id: c.id }, data: { blocks: ["LIVE", "PRACTICE"] } });
    await db.video.create({ data: { lessonId: a.id, status: "READY", originalName: "a.mp4", sizeBytes: 1, keyHex: "00" } });
    await db.video.create({ data: { lessonId: b.id, status: "PROCESSING", originalName: "b.mp4", sizeBytes: 1, keyHex: "00" } });
    const outline = await getCourseOutline(course.id);
    expect(outline.modules[0].lessons.map((l) => l.kind)).toEqual(["VIDEO", "QUIZ", "LIVE"]);
  });
});
