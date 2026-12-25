import { beforeEach, describe, expect, it, vi } from "vitest";

const readSessionToken = vi.fn<() => Promise<string | undefined>>();
vi.mock("@/server/auth/cookies", () => ({ readSessionToken: () => readSessionToken() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: (): never => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { db } from "@/lib/db";
import { createSession } from "@/server/auth/session";
import * as learn from "@/server/learning/actions";
import * as study from "@/server/study/actions";
import * as studyAdmin from "@/server/study/admin-actions";
import { recordStudyAction } from "@/server/portal/actions";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let ids: string[];
let studentId: string;
let studentToken: string;
let adminToken: string;

beforeEach(async () => {
  await resetDb();
  revalidatePath.mockReset();
  const student = await makeUser();
  studentId = student.id;
  studentToken = await createSession(student.id);
  adminToken = await createSession((await makeUser({ role: "ADMIN" })).id);
  const course = await makeCourse({ status: "PUBLISHED", lessons: 2 });
  ids = (await db.lesson.findMany({ where: { module: { courseId: course.id } }, orderBy: { position: "asc" }, select: { id: true } })).map((l) => l.id);
  await db.enrollment.create({ data: { userId: student.id, courseId: course.id, source: "ADMIN" } });
  readSessionToken.mockImplementation(async () => studentToken);
});

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

/** Every student action on a lesson, with an input that would be fine on an open one. */
const onLesson: Array<[string, (id: string) => Promise<unknown>]> = [
  ["savePosition", (id) => learn.savePositionAction(id, 15)],
  ["complete", (id) => learn.completeLessonAction(id)],
  ["submitQuiz", (id) => learn.submitQuizAction(id, [0])],
  ["startQuiz", (id) => learn.startQuizAction(id)],
  ["submitPractice", (id) => learn.submitPracticeAction(id, [0, 1])],
  ["addNote", (id) => study.addNoteAction(id, form({ body: "note" }))],
  ["report", (id) => study.reportLessonAction(id, form({ message: "typo" }))],
  ["ask", (id) => study.askQuestionAction(id, "why?", 12)],
  ["recordStudy", (id) => recordStudyAction(id)],
];

describe("student actions on a lesson", () => {
  it.each(onLesson)("%s: needs a login, and does nothing on a locked lesson", async (_name, run) => {
    const quiz = await db.quiz.create({ data: { lessonId: ids[1]!, timeLimitMin: 5, questions: { create: [{ text: "q", options: ["a", "b"], correctIndex: 0, position: 0 }] } } });
    await db.practice.create({ data: { lessonId: ids[1]!, kind: "ORDER", title: "p", data: { items: ["a", "b"] } } });
    expect(await run(ids[1]!)).toEqual({ ok: false, error: "classroom.error.locked" });
    readSessionToken.mockImplementation(async () => undefined);
    await expect(run(ids[1]!)).rejects.toThrow("NEXT_REDIRECT:/login");
    const written = await Promise.all([
      db.lessonProgress.count(), db.quizAttempt.count(), db.quizStart.count({ where: { quizId: quiz.id } }), db.practiceAttempt.count(),
      db.lessonNote.count(), db.lessonReport.count(), db.lessonQuestion.count(), db.learningDay.count(),
    ]);
    expect(written).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("brings the fresh page along when the lesson was locked or deleted meanwhile", async () => {
    await learn.savePositionAction(ids[1]!, 15);
    expect(revalidatePath).toHaveBeenCalledWith("/learn/[slug]", "layout");
    revalidatePath.mockReset();
    await db.lesson.delete({ where: { id: ids[0]! } });
    expect(await learn.savePositionAction(ids[0]!, 15)).toEqual({ ok: false, error: "learn.error.notFound" });
    expect(revalidatePath).toHaveBeenCalledWith("/learn/[slug]", "layout");
  });

  it("saving the position refreshes the page only when the lesson is done with it", async () => {
    await db.video.create({ data: { lessonId: ids[0]!, originalName: "a.mp4", sizeBytes: 1, keyHex: "00", status: "READY", durationSec: 30 } });
    expect(await learn.savePositionAction(ids[0]!, 15)).toEqual({ ok: true });
    expect(revalidatePath).not.toHaveBeenCalled();
    await db.lessonProgress.updateMany({ data: { updatedAt: new Date(Date.now() - 15_000) } });
    expect(await learn.savePositionAction(ids[0]!, 30)).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/learn/[slug]", "layout");
    // the next lesson is open now
    expect(await learn.savePositionAction(ids[1]!, 1)).toEqual({ ok: true });
  });

  it("answers a practice", async () => {
    await db.practice.create({ data: { lessonId: ids[0]!, kind: "WRITE", title: "p", data: { task: "t", checklist: ["c"], minChars: 10 } } });
    expect(await learn.submitPracticeAction(ids[0]!, "junk")).toEqual({ ok: false, error: "learn.error.invalid" });
    expect(await learn.submitPracticeAction(ids[0]!, { text: "long enough text", checked: [0] })).toEqual({ ok: true, result: { passed: true, wrong: 0, completed: true } });
  });
});

describe("answering questions", () => {
  it("is for admins only", async () => {
    await study.askQuestionAction(ids[0]!, "why?", 12);
    const q = await db.lessonQuestion.findFirstOrThrow({ where: { userId: studentId } });
    await expect(studyAdmin.answerQuestionAction(q.id, form({ answer: "because" }))).rejects.toMatchObject({ name: "ForbiddenError" });
    readSessionToken.mockImplementation(async () => adminToken);
    expect(await studyAdmin.answerQuestionAction(q.id, form({ answer: " " }))).toEqual({ ok: false, error: "admin.error.invalidInput" });
    expect(await studyAdmin.answerQuestionAction(q.id, form({ answer: "because" }))).toEqual({ ok: true });
    expect(await db.lessonQuestion.findFirstOrThrow()).toMatchObject({ answer: "because", positionSec: 12 });
  });

  it("action files export only async functions", () => {
    for (const [name, fn] of [...Object.entries(learn), ...Object.entries(study), ...Object.entries(studyAdmin)]) {
      expect((fn as { constructor: { name: string } }).constructor.name, name).toBe("AsyncFunction");
    }
  });
});
