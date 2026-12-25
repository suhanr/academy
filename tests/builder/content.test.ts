import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  addLessonFile, clearBlock, deleteLessonFile, forgetVideoLength, getLessonData, renameLessonFile, saveContent, setLessonMinutes, type PracticeData, type QuizData,
} from "@/server/builder/content";
import { lessonFileSize } from "@/server/files/storage";
import { createLiveSession, updateLiveSession } from "@/server/learning/live";
import { makeCourse, makeUser, resetDb } from "../helpers/db";
import { withTempVideoDir } from "./helpers";

withTempVideoDir();
let actorId: string;
let courseId: string;
let lessonId: string;

beforeEach(async () => {
  await resetDb();
  actorId = (await makeUser({ role: "ADMIN" })).id;
  courseId = (await makeCourse({ lessons: 2 })).id;
  lessonId = (await db.lesson.findFirstOrThrow({ orderBy: { position: "asc" } })).id;
});

const code = (c: string) => ({ code: c });
const read = () => getLessonData(courseId, lessonId);
const quiz: QuizData = { passPercent: 70, timeLimitMin: null, negativePercent: 0, questions: [{ text: "Q", options: ["a", "b"], correctIndex: 1, explanation: "why" }] };
const practice: PracticeData = { title: "Sort it", hint: "", content: { kind: "ORDER", data: { items: ["one", "two", "three"] } } as PracticeData["content"] };

describe("text", () => {
  it("saves, and refuses an edit that started from an older text", async () => {
    const before = await read();
    expect(before.text.data).toBe("");
    const a = await saveContent(lessonId, before.text.version, { kind: "TEXT", data: "## Hello" }, actorId);
    expect((await read()).text).toEqual({ version: a.version, data: "## Hello" });
    await expect(saveContent(lessonId, before.text.version, { kind: "TEXT", data: "Other tab" }, actorId)).rejects.toMatchObject(code("CONFLICT"));
    // The same text again is the repeat of a save whose answer got lost.
    expect(await saveContent(lessonId, before.text.version, { kind: "TEXT", data: "## Hello" }, actorId)).toEqual(a);
    expect(await db.auditLog.count()).toBe(1);
  });
  it("a description that was only the old text goes with the first edit", async () => {
    await db.lesson.update({ where: { id: lessonId }, data: { description: "Old", body: "Old" } });
    const before = await read();
    expect(before.text.data).toBe("Old");
    await saveContent(lessonId, before.text.version, { kind: "TEXT", data: "Old and new" }, actorId);
    expect(await db.lesson.findUnique({ where: { id: lessonId }, select: { body: true, description: true } })).toEqual({ body: "Old and new", description: null });
  });
  it("leaves a lesson's short intro alone when the text is emptied or removed", async () => {
    await db.lesson.update({ where: { id: lessonId }, data: { description: "Intro", body: "Text", blocks: ["TEXT"] } });
    const before = await read();
    expect(before.text.data).toBe("Text");
    await saveContent(lessonId, before.text.version, { kind: "TEXT", data: "" }, actorId);
    expect((await read()).text.data).toBe("");
    await clearBlock(lessonId, "TEXT", actorId);
    expect(await db.lesson.findUnique({ where: { id: lessonId }, select: { body: true, description: true } })).toEqual({ body: "", description: "Intro" });
  });
  it("refuses too long text and unknown lessons", async () => {
    const { version } = (await read()).text;
    await expect(saveContent(lessonId, version, { kind: "TEXT", data: "x".repeat(40_001) }, actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(saveContent("nope", version, { kind: "TEXT", data: "x" }, actorId)).rejects.toMatchObject(code("NOT_FOUND"));
  });
});

describe("quiz and practice", () => {
  it("editing a passed quiz keeps the pass", async () => {
    const v1 = await saveContent(lessonId, (await read()).quiz.version, { kind: "QUIZ", data: quiz }, actorId);
    const row = await db.quiz.findUniqueOrThrow({ where: { lessonId } });
    const student = await makeUser();
    await db.quizAttempt.create({ data: { userId: student.id, quizId: row.id, passed: true, scorePercent: 100, answers: [] } });
    const v2 = await saveContent(lessonId, v1.version, { kind: "QUIZ", data: { ...quiz, passPercent: 90, questions: [...quiz.questions, ...quiz.questions] } }, actorId);
    expect(v2.version).not.toBe(v1.version);
    expect(await db.quizAttempt.count({ where: { quizId: row.id, passed: true } })).toBe(1);
    expect((await read()).quiz).toMatchObject({ version: v2.version, data: { passPercent: 90 } });
    await expect(saveContent(lessonId, v1.version, { kind: "QUIZ", data: { ...quiz, passPercent: 10 } }, actorId)).rejects.toMatchObject(code("CONFLICT"));
  });
  it("editing a passed practice keeps the pass", async () => {
    const v1 = await saveContent(lessonId, (await read()).practice.version, { kind: "PRACTICE", data: practice }, actorId);
    const row = await db.practice.findUniqueOrThrow({ where: { lessonId } });
    const student = await makeUser();
    await db.practiceAttempt.create({ data: { userId: student.id, practiceId: row.id, passed: true, answer: [] } });
    const v2 = await saveContent(lessonId, v1.version, { kind: "PRACTICE", data: { ...practice, title: "New title", hint: "Think" } }, actorId);
    expect(await db.practiceAttempt.count({ where: { practiceId: row.id, passed: true } })).toBe(1);
    expect((await read()).practice).toEqual({ version: v2.version, data: { ...practice, title: "New title", hint: "Think" } });
    expect(await saveContent(lessonId, v1.version, { kind: "PRACTICE", data: { ...practice, title: "New title", hint: "Think" } }, actorId)).toEqual(v2);
    await expect(saveContent(lessonId, v1.version, { kind: "PRACTICE", data: practice }, actorId)).rejects.toMatchObject(code("CONFLICT"));
  });
  it("refuses a quiz without a question and a practice the student screen could not show", async () => {
    const { quiz: q, practice: p } = await read();
    await expect(saveContent(lessonId, q.version, { kind: "QUIZ", data: { ...quiz, questions: [] } }, actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(saveContent(lessonId, p.version, { kind: "PRACTICE", data: { ...practice, content: { kind: "ORDER", data: { items: ["one"] } } } }, actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
    expect(await db.quiz.count()).toBe(0);
    expect(await db.practice.count()).toBe(0);
  });
});

describe("files", () => {
  const pdf = Buffer.from("%PDF-1.4 test");
  it("adds, renames and deletes a file", async () => {
    const f = await addLessonFile(lessonId, "../my_price-list.pdf", pdf, actorId);
    expect(f).toMatchObject({ title: "..my price list", fileName: "..my_price-list.pdf", sizeBytes: pdf.length });
    expect(await lessonFileSize(f.id)).toBe(pdf.length);
    await renameLessonFile(f.id, "  Price list ", actorId);
    expect((await read()).files).toMatchObject([{ id: f.id, title: "Price list" }]);
    await expect(renameLessonFile(f.id, " ", actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
    await deleteLessonFile(f.id, actorId);
    expect((await read()).files).toEqual([]);
    expect(await lessonFileSize(f.id)).toBeNull();
    await expect(deleteLessonFile(f.id, actorId)).rejects.toMatchObject(code("NOT_FOUND"));
    // The log names the lesson, which is still there when the file is not.
    const log = await db.auditLog.findMany({ where: { action: { startsWith: "file." } }, orderBy: { createdAt: "asc" }, select: { action: true, entityType: true, entityId: true } });
    expect(log).toEqual(["file.add", "file.rename", "file.delete"].map((action) => ({ action, entityType: "Lesson", entityId: lessonId })));
  });
  it("refuses a file that is not what its name says, and one that is too big", async () => {
    await expect(addLessonFile(lessonId, "a.pdf", Buffer.from("MZ"), actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(addLessonFile(lessonId, "a.pdf", Buffer.concat([pdf, Buffer.alloc(4 * 1024 * 1024)]), actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
    expect(await db.lessonFile.count()).toBe(0);
  });
});

describe("clearBlock", () => {
  it("deletes what the block held and nothing else", async () => {
    const start = await read();
    await saveContent(lessonId, start.text.version, { kind: "TEXT", data: "Text" }, actorId);
    await saveContent(lessonId, start.quiz.version, { kind: "QUIZ", data: quiz }, actorId);
    await saveContent(lessonId, start.practice.version, { kind: "PRACTICE", data: practice }, actorId);
    const f = await addLessonFile(lessonId, "a.pdf", Buffer.from("%PDF-1.4"), actorId);
    await clearBlock(lessonId, "TEXT", actorId);
    expect((await read()).text.data).toBe("");
    expect((await read()).quiz.data).not.toBeNull();
    await clearBlock(lessonId, "QUIZ", actorId);
    await clearBlock(lessonId, "PRACTICE", actorId);
    await clearBlock(lessonId, "FILE", actorId);
    expect(await read()).toMatchObject({ quiz: { data: null }, practice: { data: null }, files: [] });
    expect(await lessonFileSize(f.id)).toBeNull();
  });
  it("a video takes its own length with it, but not one the trainer typed", async () => {
    await db.video.create({ data: { lessonId, originalName: "v", sizeBytes: 1, keyHex: "00", status: "READY", durationSec: 95 } });
    await db.lesson.update({ where: { id: lessonId }, data: { durationSec: 95 } });
    expect(await setLessonMinutes(lessonId, 12, actorId)).toBe(720);
    await forgetVideoLength(lessonId);
    expect((await db.lesson.findUniqueOrThrow({ where: { id: lessonId } })).durationSec).toBe(720);
    expect(await setLessonMinutes(lessonId, null, actorId)).toBe(95);
    await clearBlock(lessonId, "VIDEO", actorId);
    expect((await db.lesson.findUniqueOrThrow({ where: { id: lessonId } })).durationSec).toBeNull();
    for (const bad of [0, 1.5, 1441, Number.NaN]) await expect(setLessonMinutes(lessonId, bad, actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
  });
});

describe("live classes of a lesson", () => {
  const input = { title: "Q&A", startsAt: new Date("2099-01-01T13:30:00Z"), durationMin: 60, capacity: 20, meetingUrl: "https://meet.example.com/x" };
  it("is tied to the lesson, shown in Bangladesh time, editable, and only untied when the block goes", async () => {
    const id = await createLiveSession(courseId, { ...input, lessonId }, actorId);
    expect((await read()).live).toMatchObject([{ id, startsAt: "2099-01-01T19:30", booked: 0, status: "SCHEDULED" }]);
    await updateLiveSession(id, { ...input, capacity: 30 }, actorId);
    expect((await read()).live[0]).toMatchObject({ capacity: 30 });
    await expect(updateLiveSession(id, { ...input, meetingUrl: "http://x.test" }, actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(updateLiveSession("nope", input, actorId)).rejects.toMatchObject(code("NOT_FOUND"));
    await clearBlock(lessonId, "LIVE", actorId);
    expect(await db.liveSession.findUniqueOrThrow({ where: { id } })).toMatchObject({ lessonId: null, status: "SCHEDULED" });
  });
  it("refuses a lesson of another course", async () => {
    const other = await makeCourse();
    const foreign = await db.lesson.findFirstOrThrow({ where: { module: { courseId: other.id } } });
    await expect(createLiveSession(courseId, { ...input, lessonId: foreign.id }, actorId)).rejects.toMatchObject(code("NOT_FOUND"));
    await expect(getLessonData(courseId, foreign.id)).rejects.toMatchObject(code("NOT_FOUND"));
  });
});
