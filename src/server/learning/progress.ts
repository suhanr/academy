import { db } from "@/lib/db";
import { LearnError } from "./errors";

const MAX_POSITION_SEC = 24 * 60 * 60;

export type CourseProgress = {
  total: number;
  completed: number;
  percent: number;
  completedLessonIds: Set<string>;
};

function percentOf(completed: number, total: number): number {
  return total === 0 ? 0 : Math.round((completed / total) * 100);
}

/** Remembers where the student stopped. Callers must have checked access. */
export async function savePosition(userId: string, lessonId: string, positionSec: number): Promise<void> {
  if (!Number.isFinite(positionSec)) throw new LearnError("INVALID_INPUT", "position");
  const position = Math.min(MAX_POSITION_SEC, Math.max(0, Math.floor(positionSec)));
  await db.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    create: { userId, lessonId, positionSec: position },
    update: { positionSec: position },
  });
}

export async function hasPassedQuiz(userId: string, lessonId: string): Promise<boolean> {
  const quiz = await db.quiz.findUnique({ where: { lessonId }, select: { id: true } });
  if (!quiz) return true;
  const passed = await db.quizAttempt.findFirst({
    where: { userId, quizId: quiz.id, passed: true },
    select: { id: true },
  });
  return passed !== null;
}

/**
 * Marks a lesson done (idempotent). A lesson with a quiz can only be completed after passing it.
 * Callers must have checked access.
 */
export async function completeLesson(userId: string, lessonId: string): Promise<void> {
  if (!(await hasPassedQuiz(userId, lessonId))) throw new LearnError("QUIZ_NOT_PASSED", "quiz not passed");
  const now = new Date();
  const row = await db.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    create: { userId, lessonId, completedAt: now },
    update: {},
    select: { completedAt: true },
  });
  if (row.completedAt === null) {
    await db.lessonProgress.updateMany({ where: { userId, lessonId, completedAt: null }, data: { completedAt: now } });
  }
}

export async function courseProgress(userId: string, courseId: string): Promise<CourseProgress> {
  const lessons = await db.lesson.findMany({ where: { module: { courseId } }, select: { id: true } });
  const done = await db.lessonProgress.findMany({
    where: { userId, completedAt: { not: null }, lessonId: { in: lessons.map((l) => l.id) } },
    select: { lessonId: true },
  });
  const completedLessonIds = new Set(done.map((d) => d.lessonId));
  return {
    total: lessons.length,
    completed: completedLessonIds.size,
    percent: percentOf(completedLessonIds.size, lessons.length),
    completedLessonIds,
  };
}

/** Completed-lesson counts for several courses at once (dashboard). */
export async function progressByCourse(
  userId: string,
  courseIds: string[],
): Promise<Map<string, { total: number; completed: number; percent: number }>> {
  const out = new Map<string, { total: number; completed: number; percent: number }>();
  if (courseIds.length === 0) return out;
  const lessons = await db.lesson.findMany({
    where: { module: { courseId: { in: courseIds } } },
    select: { id: true, module: { select: { courseId: true } } },
  });
  const done = await db.lessonProgress.findMany({
    where: { userId, completedAt: { not: null }, lessonId: { in: lessons.map((l) => l.id) } },
    select: { lessonId: true },
  });
  const doneIds = new Set(done.map((d) => d.lessonId));
  for (const id of courseIds) out.set(id, { total: 0, completed: 0, percent: 0 });
  for (const l of lessons) {
    const entry = out.get(l.module.courseId);
    if (!entry) continue;
    entry.total += 1;
    if (doneIds.has(l.id)) entry.completed += 1;
  }
  for (const entry of out.values()) entry.percent = percentOf(entry.completed, entry.total);
  return out;
}

/** The enrolled course the student touched most recently (for "Continue learning"), or null. */
export async function lastActiveCourseId(userId: string): Promise<string | null> {
  const row = await db.lessonProgress.findFirst({
    where: { userId, lesson: { module: { course: { enrollments: { some: { userId } } } } } },
    orderBy: { updatedAt: "desc" },
    select: { lesson: { select: { module: { select: { courseId: true } } } } },
  });
  return row?.lesson.module.courseId ?? null;
}
