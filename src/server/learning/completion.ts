import { db } from "@/lib/db";
import { parsePractice } from "@/lib/practice";
import { recordStudyTime } from "@/server/portal/time";

// When is a lesson done? The one place that knows. A lesson asks for its video (really watched), its
// quiz and its practice, as far as they exist; anything the trainer placed but has not filled in never
// stands in the way. A lesson that asks for nothing (reading only) is finished with a button.

/** The share of a video that has to be watched. */
const WATCH_SHARE = 0.8;

/** Rounded down, because positions are saved in whole seconds and lengths are rounded. */
export function neededSec(durationSec: number): number {
  return Math.floor(durationSec * WATCH_SHARE);
}

export type LessonNeed = { kind: "VIDEO"; done: boolean; watchSec: number; leftSec: number } | { kind: "QUIZ" | "PRACTICE"; done: boolean };

export type LessonCompletion = {
  /** Finished once is finished for good, whatever the trainer adds later. */
  completed: boolean;
  /** What the lesson asks for; empty for a reading lesson. */
  needs: LessonNeed[];
};

/** Null when the lesson does not exist. Callers must have checked access. */
export async function lessonCompletion(userId: string, lessonId: string): Promise<LessonCompletion | null> {
  const passedOnce = { where: { userId, passed: true }, take: 1, select: { id: true } } as const;
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: {
      video: { select: { status: true, durationSec: true } },
      quiz: { select: { _count: { select: { questions: true } }, attempts: passedOnce } },
      practice: { select: { kind: true, data: true, attempts: passedOnce } },
      progress: { where: { userId }, select: { watchedSec: true, completedAt: true } },
    },
  });
  if (!lesson) return null;
  const progress = lesson.progress[0];
  const needs: LessonNeed[] = [];
  // Without a known length there is nothing to measure against, so such a video is not asked for.
  if (lesson.video?.status === "READY" && lesson.video.durationSec) {
    const watchSec = neededSec(lesson.video.durationSec);
    const leftSec = Math.max(0, watchSec - (progress?.watchedSec ?? 0));
    needs.push({ kind: "VIDEO", done: leftSec === 0, watchSec, leftSec });
  }
  if (lesson.quiz && lesson.quiz._count.questions > 0) needs.push({ kind: "QUIZ", done: lesson.quiz.attempts.length > 0 });
  if (lesson.practice && parsePractice(lesson.practice.kind, lesson.practice.data)) {
    needs.push({ kind: "PRACTICE", done: lesson.practice.attempts.length > 0 });
  }
  return { completed: progress?.completedAt != null, needs };
}

/** Marks the lesson done; false when it already was. */
export async function markDone(userId: string, lessonId: string): Promise<boolean> {
  const now = new Date();
  await db.lessonProgress.createMany({ data: [{ userId, lessonId }], skipDuplicates: true });
  const { count } = await db.lessonProgress.updateMany({ where: { userId, lessonId, completedAt: null }, data: { completedAt: now } });
  // A finished lesson makes today a study day, even when the page was open for less than a minute.
  if (count > 0) await recordStudyTime(userId, now);
  return count > 0;
}

/**
 * Called after every step forward (video watched, quiz or practice passed): the lesson finishes by
 * itself once nothing is open any more. True when that happened just now.
 */
export async function settleLesson(userId: string, lessonId: string, known?: LessonCompletion | null): Promise<boolean> {
  const c = known ?? (await lessonCompletion(userId, lessonId));
  if (!c || c.completed || c.needs.length === 0 || c.needs.some((n) => !n.done)) return false;
  return markDone(userId, lessonId);
}
