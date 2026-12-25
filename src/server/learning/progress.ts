import { db } from "@/lib/db";
import { lessonCompletion, markDone, settleLesson } from "./completion";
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

/** A save this long after the last one is judged as if this much time had passed (breaks, sleep). */
const MAX_GAP_SEC = 60;
/** The first save of a lesson has nothing to compare with; the player saves about every 15 s. */
const FIRST_GAP_SEC = 20;
/** Fastest playback that counts, and how much timers may be off. */
const MAX_SPEED = 2;
const JITTER_SEC = 5;

/** Seconds of video that can really have been played since the last save; 0 for a jump ahead. */
function playedSince(last: { positionSec: number; updatedAt: Date } | null, position: number, now: Date): number {
  const gap = last ? Math.min(MAX_GAP_SEC, Math.max(0, (now.getTime() - last.updatedAt.getTime()) / 1000)) : FIRST_GAP_SEC;
  const possible = Math.floor(gap * MAX_SPEED);
  const from = last?.positionSec ?? 0;
  // After going back, the stretch from the very start is the most that can have been played.
  const stretch = position >= from ? position - from : position;
  return stretch > possible + JITTER_SEC ? 0 : Math.min(stretch, possible);
}

/** What changed with this save: enough of the video is watched now, and with it maybe the whole lesson. */
export type SavedPosition = { videoDone: boolean; completed: boolean };

/** Remembers where the student is in the video and counts the time really watched. Callers must have checked access. */
export async function savePosition(userId: string, lessonId: string, positionSec: number, now: Date = new Date()): Promise<SavedPosition> {
  if (!Number.isFinite(positionSec)) throw new LearnError("INVALID_INPUT", "position");
  const position = Math.min(MAX_POSITION_SEC, Math.max(0, Math.floor(positionSec)));
  const last = await db.lessonProgress.findUnique({
    where: { userId_lessonId: { userId, lessonId } },
    select: { positionSec: true, watchedSec: true, updatedAt: true, completedAt: true },
  });
  const played = playedSince(last, position, now);
  const watched = played > 0 ? { watchedAt: now } : {};
  if (!last) {
    await db.lessonProgress.createMany({ data: [{ userId, lessonId, positionSec: position, watchedSec: played, updatedAt: now, ...watched }], skipDuplicates: true });
  } else {
    // updatedAt in the filter: when two tabs save at the same moment, only one of them counts.
    await db.lessonProgress.updateMany({
      where: { userId, lessonId, updatedAt: last.updatedAt },
      data: { positionSec: position, watchedSec: { increment: played }, updatedAt: now, ...watched },
    });
  }
  if (last?.completedAt || played === 0) return { videoDone: false, completed: false };
  const c = await lessonCompletion(userId, lessonId);
  const videoDone = c?.needs.some((n) => n.kind === "VIDEO" && n.done && (last?.watchedSec ?? 0) < n.watchSec) ?? false;
  return { videoDone, completed: await settleLesson(userId, lessonId, c) };
}

/** Whether the student ever got anywhere in this lesson (shown when it is locked again). */
export async function hasStarted(userId: string, lessonId: string): Promise<boolean> {
  return (await db.lessonProgress.count({ where: { userId, lessonId } })) > 0;
}

/**
 * The student says they are finished (the button of a reading lesson). Refused while the lesson still
 * waits for something; harmless when it is done already. Callers must have checked access.
 */
export async function completeLesson(userId: string, lessonId: string): Promise<void> {
  const c = await lessonCompletion(userId, lessonId);
  if (!c) throw new LearnError("NOT_FOUND", "lesson not found");
  if (c.completed) return;
  if (c.needs.some((n) => !n.done)) throw new LearnError("NOT_FINISHED", "lesson not finished");
  await markDone(userId, lessonId);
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
