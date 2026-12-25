import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  answerQuestion,
  askQuestion,
  countOpenQuestions,
  freshAnswer,
  listAnsweredQuestions,
  listLessonQuestions,
  listQuestions,
  QUESTION_LIMITS,
} from "@/server/study/questions";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let admin: { id: string; role: "ADMIN" };
let student: { id: string; role: "STUDENT" };
let courseSlug: string;
let lessons: { id: string }[];

beforeEach(async () => {
  await resetDb();
  admin = { id: (await makeUser({ role: "ADMIN" })).id, role: "ADMIN" };
  student = { id: (await makeUser({ name: "Rahima", email: "rahima@example.com" })).id, role: "STUDENT" };
  const course = await makeCourse({ status: "PUBLISHED", lessons: 2 });
  courseSlug = course.slug;
  lessons = await db.lesson.findMany({ where: { module: { courseId: course.id } }, orderBy: { position: "asc" }, select: { id: true } });
  await db.enrollment.create({ data: { userId: student.id, courseId: course.id, source: "ADMIN" } });
});

const first = () => lessons[0]!.id;
const rejects = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });

describe("asking", () => {
  it("stores the question with the place in the video", async () => {
    await askQuestion(student, first(), { body: "  Why is that?  ", positionSec: 302.7 });
    expect(await listLessonQuestions(student.id, first())).toMatchObject([{ body: "Why is that?", positionSec: 302, answer: "", answeredAt: null }]);
    expect(await countOpenQuestions()).toBe(1);
  });

  it("goes without a place when there is none", async () => {
    for (const positionSec of [null, undefined, -4, Number.NaN, 9e9, "12"]) await askQuestion(student, first(), { body: "q", positionSec });
    expect((await listLessonQuestions(student.id, first())).every((q) => q.positionSec === null)).toBe(true);
  });

  it("is private to the student", async () => {
    await askQuestion(student, first(), { body: "mine", positionSec: null });
    expect(await listLessonQuestions((await makeUser()).id, first())).toEqual([]);
  });

  it("refuses empty and long texts, locked lessons and outsiders", async () => {
    await rejects(askQuestion(student, first(), { body: "  ", positionSec: null }), "INVALID_INPUT");
    await rejects(askQuestion(student, first(), { body: 4, positionSec: null }), "INVALID_INPUT");
    await rejects(askQuestion(student, first(), { body: "x".repeat(QUESTION_LIMITS.body + 1), positionSec: null }), "INVALID_INPUT");
    await rejects(askQuestion(student, lessons[1]!.id, { body: "q", positionSec: null }), "LOCKED");
    await rejects(askQuestion({ id: (await makeUser()).id, role: "STUDENT" }, first(), { body: "q", positionSec: null }), "NOT_FOUND");
  });

  it("is limited per day", async () => {
    for (let i = 0; i < QUESTION_LIMITS.perDay; i++) await askQuestion(student, first(), { body: `q${i}`, positionSec: null });
    await rejects(askQuestion(student, first(), { body: "one more", positionSec: null }), "TOO_MANY");
    await askQuestion(student, first(), { body: "tomorrow", positionSec: null }, new Date(Date.now() + 25 * 3600 * 1000));
  });
});

describe("answering", () => {
  async function ask(body: string, createdAt: string) {
    return (await db.lessonQuestion.create({ data: { userId: student.id, lessonId: first(), body, createdAt: new Date(createdAt) } })).id;
  }

  it("shows the trainer open questions first, the longest waiting on top, then the latest answers", async () => {
    const a = await ask("a", "2026-12-01T00:00:00Z");
    const b = await ask("b", "2026-12-02T00:00:00Z");
    await ask("c", "2026-12-03T00:00:00Z");
    await ask("d", "2026-12-04T00:00:00Z");
    await answerQuestion(a, "answer a", admin.id, new Date("2026-12-05T00:00:00Z"));
    await answerQuestion(b, "answer b", admin.id, new Date("2026-12-06T00:00:00Z"));
    const { open, answered } = await listQuestions();
    expect(open.map((q) => q.body)).toEqual(["c", "d"]);
    expect(answered.map((q) => q.body)).toEqual(["b", "a"]);
    expect(open[0]).toMatchObject({ student: { name: "Rahima", email: "rahima@example.com" }, lesson: { id: first(), courseSlug } });
    expect(await countOpenQuestions()).toBe(2);
  });

  it("can be corrected later without moving the answer's date", async () => {
    const id = await ask("a", "2026-12-01T00:00:00Z");
    const when = new Date("2026-12-05T00:00:00Z");
    await answerQuestion(id, "  first  ", admin.id, when);
    await answerQuestion(id, "better", admin.id, new Date("2026-12-07T00:00:00Z"));
    expect(await listAnsweredQuestions(student.id, 5)).toEqual([
      { id, lessonId: first(), lessonTitle: "Lesson 1", courseSlug, body: "a", answer: "better", answeredAt: when },
    ]);
    const audit = await db.auditLog.findMany({ where: { entityId: id }, orderBy: { createdAt: "asc" } });
    expect(audit.map((e) => [e.actorId, e.action])).toEqual([[admin.id, "question.answer"], [admin.id, "question.answerEdit"]]);
  });

  it("refuses an empty answer and an unknown question", async () => {
    const id = await ask("a", "2026-12-01T00:00:00Z");
    await rejects(answerQuestion(id, "   ", admin.id), "INVALID_INPUT");
    await rejects(answerQuestion(id, "x".repeat(QUESTION_LIMITS.answer + 1), admin.id), "INVALID_INPUT");
    await rejects(answerQuestion("missing", "hello", admin.id), "NOT_FOUND");
    expect(await countOpenQuestions()).toBe(1);
  });

  it("lists a student's newest answers only", async () => {
    for (let i = 1; i <= 3; i++) await answerQuestion(await ask(`q${i}`, `2026-12-0${i}T00:00:00Z`), "ok", admin.id, new Date(`2026-12-1${i}T00:00:00Z`));
    await ask("open", "2026-12-04T00:00:00Z");
    expect((await listAnsweredQuestions(student.id, 2)).map((q) => q.body)).toEqual(["q3", "q2"]);
    expect(await listAnsweredQuestions(admin.id, 5)).toEqual([]);
  });

  it("tells about the latest answer of the course for two weeks", async () => {
    const { id: courseId } = await db.course.findFirstOrThrow({ select: { id: true } });
    const now = new Date("2026-12-20T00:00:00Z");
    expect(await freshAnswer(student.id, courseId, now)).toBeNull();
    await answerQuestion(await ask("old", "2026-12-01T00:00:00Z"), "ok", admin.id, new Date("2026-12-02T00:00:00Z"));
    expect(await freshAnswer(student.id, courseId, now)).toBeNull();
    await answerQuestion(await ask("new", "2026-12-01T00:00:00Z"), "ok", admin.id, new Date("2026-12-10T00:00:00Z"));
    expect(await freshAnswer(student.id, courseId, now)).toMatchObject({ body: "new", lessonId: first() });
    expect(await freshAnswer(student.id, (await makeCourse()).id, now)).toBeNull();
    expect(await freshAnswer(admin.id, courseId, now)).toBeNull();
  });
});
