import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { requireLessonAccess } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";
import { completeLesson, courseProgress, progressByCourse, savePosition } from "@/server/learning/progress";
import { deleteQuiz, getQuizForEdit, getQuizForStudent, saveQuiz, scoreQuiz, startQuiz, submitQuiz, TIME_GRACE_SEC } from "@/server/learning/quiz";
import { getLearnCourse } from "@/server/learning/queries";
import { lastSevenDays } from "@/server/portal/time";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let admin: { id: string; role: "ADMIN" };
let student: { id: string; role: "STUDENT" };
let outsider: { id: string; role: "STUDENT" };
let courseId: string;
let lessons: { id: string }[];

beforeEach(async () => {
  await resetDb();
  const a = await makeUser({ role: "ADMIN" });
  const s = await makeUser();
  const o = await makeUser();
  admin = { id: a.id, role: "ADMIN" };
  student = { id: s.id, role: "STUDENT" };
  outsider = { id: o.id, role: "STUDENT" };
  const course = await makeCourse({ status: "PUBLISHED", lessons: 3 });
  courseId = course.id;
  lessons = await db.lesson.findMany({ where: { module: { courseId } }, orderBy: { position: "asc" }, select: { id: true } });
  await db.enrollment.create({ data: { userId: student.id, courseId, source: "ADMIN" } });
});

const QUIZ = {
  passPercent: 60,
  questions: [
    { text: "Q1", options: ["a", "b"], correctIndex: 0 },
    { text: "Q2", options: ["a", "b", "c"], correctIndex: 2, explanation: "because" },
  ],
};

describe("lesson access", () => {
  it("lets enrolled students and admins in, and hides the lesson from everyone else", async () => {
    await expect(requireLessonAccess(student, lessons[0]!.id)).resolves.toMatchObject({ courseId });
    await expect(requireLessonAccess(admin, lessons[0]!.id)).resolves.toMatchObject({ courseId });
    await expect(requireLessonAccess(outsider, lessons[0]!.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(requireLessonAccess(student, "nope")).rejects.toBeInstanceOf(LearnError);
    await expect(requireLessonAccess(student, "x".repeat(100))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("progress", () => {
  it("completes lessons, counts them and is idempotent", async () => {
    await completeLesson(student.id, lessons[0]!.id);
    await completeLesson(student.id, lessons[0]!.id);
    const p = await courseProgress(student.id, courseId);
    expect(p).toMatchObject({ total: 3, completed: 1, percent: 33 });
    expect(p.completedLessonIds.has(lessons[0]!.id)).toBe(true);
    const map = await progressByCourse(student.id, [courseId]);
    expect(map.get(courseId)).toEqual({ total: 3, completed: 1, percent: 33 });
  });

  it("finishing a lesson makes today a study day, once", async () => {
    await completeLesson(student.id, lessons[0]!.id);
    await completeLesson(student.id, lessons[0]!.id);
    const week = await lastSevenDays(student.id);
    expect(week.map((d) => d.seconds > 0)).toEqual([false, false, false, false, false, false, true]);
    expect(week[6]!.seconds).toBe(60);
  });

  it("remembers the position and clamps silly values", async () => {
    await savePosition(student.id, lessons[0]!.id, 125.9);
    expect((await db.lessonProgress.findFirstOrThrow()).positionSec).toBe(125);
    await savePosition(student.id, lessons[0]!.id, -5);
    expect((await db.lessonProgress.findFirstOrThrow()).positionSec).toBe(0);
    await expect(savePosition(student.id, lessons[0]!.id, Number.NaN)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("a lesson with a quiz can only be completed after passing it", async () => {
    await saveQuiz(lessons[0]!.id, QUIZ, admin.id);
    await expect(completeLesson(student.id, lessons[0]!.id)).rejects.toMatchObject({ code: "NOT_FINISHED" });
    await submitQuiz(student.id, lessons[0]!.id, [0, 2]);
    expect((await courseProgress(student.id, courseId)).completed).toBe(1);
  });

  it("resume goes to the first unfinished lesson", async () => {
    await completeLesson(student.id, lessons[0]!.id);
    const course = await getLearnCourse(student, (await db.course.findUniqueOrThrow({ where: { id: courseId } })).slug);
    expect(course!.currentId).toBe(lessons[1]!.id);
  });

  it("getLearnCourse refuses a student who is not enrolled", async () => {
    const slug = (await db.course.findUniqueOrThrow({ where: { id: courseId } })).slug;
    expect(await getLearnCourse(outsider, slug)).toBeNull();
    expect(await getLearnCourse(admin, slug)).not.toBeNull();
  });
});

describe("quizzes", () => {
  it("never shows the right answers to students", async () => {
    await saveQuiz(lessons[0]!.id, QUIZ, admin.id);
    const view = await getQuizForStudent(student.id, lessons[0]!.id);
    expect(JSON.stringify(view)).not.toContain("correctIndex");
    expect(view?.questions).toHaveLength(2);
  });

  it("scores attempts, records them and reports per-question results", async () => {
    await saveQuiz(lessons[0]!.id, QUIZ, admin.id);
    const bad = await submitQuiz(student.id, lessons[0]!.id, [1, 2]);
    expect(bad).toMatchObject({ scorePercent: 50, passed: false });
    expect(bad.results.map((r) => r.correct)).toEqual([false, true]);
    expect(bad.results[1]?.explanation).toBe("because");
    const good = await submitQuiz(student.id, lessons[0]!.id, [0, 2]);
    expect(good).toMatchObject({ scorePercent: 100, passed: true });
    expect(await db.quizAttempt.count()).toBe(2);
    expect((await getQuizForStudent(student.id, lessons[0]!.id))?.passed).toBe(true);
  });

  it("rejects malformed answers and unknown quizzes", async () => {
    await saveQuiz(lessons[0]!.id, QUIZ, admin.id);
    await expect(submitQuiz(student.id, lessons[0]!.id, [0])).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(submitQuiz(student.id, lessons[0]!.id, "x")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(submitQuiz(student.id, lessons[1]!.id, [0])).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("validates a quiz on save and replaces the old questions", async () => {
    await expect(
      saveQuiz(lessons[0]!.id, { passPercent: 60, questions: [{ text: "Q", options: ["a", "b"], correctIndex: 5 }] }, admin.id),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(saveQuiz(lessons[0]!.id, { passPercent: 0, questions: QUIZ.questions }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await saveQuiz(lessons[0]!.id, QUIZ, admin.id);
    await saveQuiz(lessons[0]!.id, { passPercent: 100, questions: [QUIZ.questions[0]!] }, admin.id);
    expect(await db.quizQuestion.count()).toBe(1);
    expect((await db.quiz.findFirstOrThrow()).passPercent).toBe(100);
    await deleteQuiz(lessons[0]!.id, admin.id);
    expect(await db.quiz.count()).toBe(0);
    await expect(deleteQuiz(lessons[0]!.id, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("timed mock test", () => {
  const TIMED = {
    passPercent: 50,
    timeLimitMin: 10,
    negativePercent: 25,
    questions: [
      { text: "Q1", options: ["a", "b"], correctIndex: 0 },
      { text: "Q2", options: ["a", "b"], correctIndex: 1 },
      { text: "Q3", options: ["a", "b"], correctIndex: 0 },
      { text: "Q4", options: ["a", "b"], correctIndex: 1 },
    ],
  };
  const t0 = new Date("2026-12-17T10:00:00Z");
  const at = (sec: number) => new Date(t0.getTime() + sec * 1000);

  it("scores with negative marking: right +1, wrong minus a quarter, blank 0, never below 0", () => {
    expect(scoreQuiz(4, 0, 4, 25)).toBe(100);
    expect(scoreQuiz(2, 2, 4, 25)).toBe(38); // (2 - 0.5) / 4 = 37.5 -> 38
    expect(scoreQuiz(2, 0, 4, 25)).toBe(50);
    expect(scoreQuiz(0, 4, 4, 100)).toBe(0);
    expect(scoreQuiz(1, 3, 4, 50)).toBe(0);
    expect(scoreQuiz(0, 0, 0, 25)).toBe(0);
    expect(scoreQuiz(1, 1, 2, 0)).toBe(50);
  });

  it("saves and returns the time limit and negative marking", async () => {
    await saveQuiz(lessons[0]!.id, TIMED, admin.id);
    expect(await getQuizForEdit(lessons[0]!.id)).toMatchObject({ timeLimitMin: 10, negativePercent: 25 });
    expect(await getQuizForStudent(student.id, lessons[0]!.id)).toMatchObject({ timeLimitMin: 10, negativePercent: 25 });
    await saveQuiz(lessons[0]!.id, { passPercent: 60, questions: QUIZ.questions }, admin.id);
    expect(await getQuizForEdit(lessons[0]!.id)).toMatchObject({ timeLimitMin: null, negativePercent: 0 });
    await expect(saveQuiz(lessons[0]!.id, { ...TIMED, timeLimitMin: 0 }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(saveQuiz(lessons[0]!.id, { ...TIMED, negativePercent: 101 }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("refuses answers when the test was never started", async () => {
    await saveQuiz(lessons[0]!.id, TIMED, admin.id);
    await expect(submitQuiz(student.id, lessons[0]!.id, [0, 1, 0, 1], t0)).rejects.toMatchObject({ code: "TIME_UP" });
  });

  it("starts a clock that a reload cannot reset, and an untimed quiz has none", async () => {
    await saveQuiz(lessons[0]!.id, TIMED, admin.id);
    expect(await startQuiz(student.id, lessons[0]!.id, t0)).toEqual({ remainingSec: 600 });
    expect(await startQuiz(student.id, lessons[0]!.id, at(120))).toEqual({ remainingSec: 480 });
    await saveQuiz(lessons[1]!.id, QUIZ, admin.id);
    expect(await startQuiz(student.id, lessons[1]!.id, t0)).toBeNull();
    await expect(startQuiz(student.id, lessons[2]!.id, t0)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("scores an attempt inside the time with negative marking and passes the lesson", async () => {
    await saveQuiz(lessons[0]!.id, TIMED, admin.id);
    await startQuiz(student.id, lessons[0]!.id, t0);
    // Q1 right, Q2 wrong, Q3 blank, Q4 right: (2 - 0.25) / 4 = 43.75 -> 44, below the 50% mark
    const fail = await submitQuiz(student.id, lessons[0]!.id, [0, 0, -1, 1], at(300));
    expect(fail).toMatchObject({ scorePercent: 44, passed: false, right: 2, wrong: 1, unanswered: 1 });
    // each attempt needs its own start
    await expect(submitQuiz(student.id, lessons[0]!.id, [0, 1, 0, 1], at(310))).rejects.toMatchObject({ code: "TIME_UP" });
    await startQuiz(student.id, lessons[0]!.id, at(400));
    const pass = await submitQuiz(student.id, lessons[0]!.id, [0, 1, 0, -1], at(500));
    expect(pass).toMatchObject({ scorePercent: 75, passed: true, right: 3, wrong: 0, unanswered: 1 });
    expect((await courseProgress(student.id, courseId)).completed).toBe(1);
  });

  it("accepts an answer inside the grace period and rejects one after it", async () => {
    await saveQuiz(lessons[0]!.id, TIMED, admin.id);
    await startQuiz(student.id, lessons[0]!.id, t0);
    await expect(submitQuiz(student.id, lessons[0]!.id, [0, 1, 0, 1], at(600 + TIME_GRACE_SEC + 1))).rejects.toMatchObject({ code: "TIME_UP" });
    await startQuiz(student.id, lessons[0]!.id, at(1000)); // the old start had expired, so this is a fresh one
    expect(await submitQuiz(student.id, lessons[0]!.id, [0, 1, 0, 1], at(1000 + 600 + TIME_GRACE_SEC))).toMatchObject({ scorePercent: 100, passed: true });
  });

  it("restarts the clock when the previous attempt had run out", async () => {
    await saveQuiz(lessons[0]!.id, TIMED, admin.id);
    await startQuiz(student.id, lessons[0]!.id, t0);
    expect(await startQuiz(student.id, lessons[0]!.id, at(700))).toEqual({ remainingSec: 600 });
  });

  it("still scores an untimed quiz without any start", async () => {
    await saveQuiz(lessons[1]!.id, QUIZ, admin.id);
    expect(await submitQuiz(student.id, lessons[1]!.id, [0, 2])).toMatchObject({ scorePercent: 100, passed: true, right: 2, wrong: 0, unanswered: 0 });
  });
});
