import { readFile } from "node:fs/promises";
import { beforeEach, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addLessonFile } from "@/server/builder/content";
import { duplicateCourse } from "@/server/courses/service";
import { lessonFilePath, removeLessonFileData } from "@/server/files/storage";
import { load, outline, withTempVideoDir } from "../builder/helpers";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

withTempVideoDir();
let actorId: string;

beforeEach(async () => {
  await resetDb();
  actorId = (await makeUser({ role: "ADMIN" })).id;
});

it("copies structure and content, but no video, live class, student or status", async () => {
  const source = await makeCourse({ title: "AI", status: "PUBLISHED", lessons: 2 });
  await db.course.update({ where: { id: source.id }, data: { sequential: false, category: "design", instructorName: "Rafi", isDemo: true } });
  const [a, b] = await db.lesson.findMany({ orderBy: { position: "asc" } });
  await db.lesson.update({ where: { id: a!.id }, data: { body: "Text", blocks: ["VIDEO", "TEXT"], durationSec: 90, isFreePreview: true } });
  await db.video.create({ data: { lessonId: a!.id, originalName: "v", sizeBytes: 1, keyHex: "00", status: "READY", durationSec: 90 } });
  await db.lesson.update({ where: { id: b!.id }, data: { durationSec: 300 } });
  await db.quiz.create({ data: { lessonId: b!.id, passPercent: 80, questions: { create: [{ text: "Q", options: ["a", "b"], correctIndex: 1, position: 0 }] } } });
  await db.practice.create({ data: { lessonId: b!.id, kind: "ORDER", title: "P", data: { items: ["1", "2"] } } });
  await db.flashcard.create({ data: { courseId: source.id, front: "f", back: "b", position: 0 } });
  const kept = await addLessonFile(b!.id, "a.pdf", Buffer.from("%PDF-1"), actorId);
  const lost = await addLessonFile(b!.id, "b.pdf", Buffer.from("%PDF-2"), actorId);
  await removeLessonFileData(lost.id);
  const student = await makeUser();
  await db.enrollment.create({ data: { userId: student.id, courseId: source.id, source: "ADMIN" } });
  await db.lessonProgress.create({ data: { userId: student.id, lessonId: a!.id } });

  const copy = await duplicateCourse(source.id, "AI (copy)", actorId);
  const loaded = await load(copy.id);
  expect(loaded).toMatchObject({ status: "DRAFT", enrolled: 0 });
  expect(loaded.doc.facts).toMatchObject({ title: "AI (copy)", sequential: false, category: "design", instructorName: "Rafi", priceBdt: 1000 });
  expect(outline(loaded.doc.modules)).toEqual(["Module 1: Lesson 1, Lesson 2"]);
  const [ca, cb] = loaded.doc.modules[0]!.lessons;
  expect(ca).toMatchObject({ blocks: ["VIDEO", "TEXT"], isFreePreview: true });
  // The first length came from the video, the second one was typed.
  expect(loaded.info[ca!.id]).toMatchObject({ text: true, video: null, students: 0, durationSec: null });
  expect(loaded.info[cb!.id]).toMatchObject({ questions: 1, practice: true, files: 1, durationSec: 300 });
  const file = await db.lessonFile.findFirstOrThrow({ where: { lessonId: cb!.id } });
  expect(file.id).not.toBe(kept.id);
  expect(await readFile(lessonFilePath(file.id), "utf8")).toBe("%PDF-1");
  expect(await db.flashcard.count({ where: { courseId: copy.id } })).toBe(1);
  expect((await db.course.findUniqueOrThrow({ where: { id: copy.id } })).isDemo).toBe(false);
  expect((await load(source.id)).doc.modules[0]!.lessons).toHaveLength(2);
  await expect(duplicateCourse("nope", "x", actorId)).rejects.toMatchObject({ code: "NOT_FOUND" });
});
