"use server";

// Student-facing server actions. Every export is a public HTTP endpoint: export ONLY async
// functions; `requireUser()` runs FIRST; the acting user always comes from the session; lesson and
// session access is re-checked on the server for every call.

import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/lib/i18n/en";
import { requireUser } from "@/server/auth/guards";
import { requireLessonAccess } from "./access";
import { bookLiveSession, cancelBooking } from "./live";
import { submitPractice, type PracticeOutcome } from "./practice";
import { completeLesson, savePosition } from "./progress";
import { startQuiz, submitQuiz, type QuizResult, type QuizTimer } from "./quiz";
import { learnFailure, refreshClassroom } from "./result";

export type LearnResult<T extends object = Record<never, never>> = ({ ok: true } & T) | { ok: false; error: MessageKey };

const INVALID = { ok: false, error: "learn.error.invalid" } as const;

/** The player calls this about every 15 s, when pausing and at the end; enough of it finishes the lesson. */
export async function savePositionAction(lessonId: string, positionSec: number): Promise<LearnResult> {
  const user = await requireUser();
  if (typeof positionSec !== "number") return INVALID;
  try {
    const ref = await requireLessonAccess(user, lessonId);
    // Refresh only when the lesson is done: a refresh every 15 s would be wasted work.
    if ((await savePosition(user.id, lessonId, positionSec)).completed) refreshClassroom(ref.courseSlug);
    return { ok: true };
  } catch (e) {
    return learnFailure("savePositionAction", e);
  }
}

/** The "I have finished" button of a lesson that waits for nothing (any more). */
export async function completeLessonAction(lessonId: string): Promise<LearnResult> {
  const user = await requireUser();
  try {
    const ref = await requireLessonAccess(user, lessonId);
    await completeLesson(user.id, lessonId);
    refreshClassroom(ref.courseSlug);
    return { ok: true };
  } catch (e) {
    return learnFailure("completeLessonAction", e);
  }
}

export async function submitQuizAction(lessonId: string, answers: number[]): Promise<LearnResult<{ result: QuizResult }>> {
  const user = await requireUser();
  try {
    const ref = await requireLessonAccess(user, lessonId);
    const result = await submitQuiz(user.id, lessonId, answers);
    refreshClassroom(ref.courseSlug);
    return { ok: true, result };
  } catch (e) {
    return learnFailure("submitQuizAction", e);
  }
}

/** Starts (or resumes) a timed quiz and returns the seconds left on the server's clock. */
export async function startQuizAction(lessonId: string): Promise<LearnResult<{ timer: QuizTimer | null }>> {
  const user = await requireUser();
  try {
    await requireLessonAccess(user, lessonId);
    return { ok: true, timer: await startQuiz(user.id, lessonId) };
  } catch (e) {
    return learnFailure("startQuizAction", e);
  }
}

export async function submitPracticeAction(lessonId: string, answer: unknown): Promise<LearnResult<{ result: PracticeOutcome }>> {
  const user = await requireUser();
  try {
    const ref = await requireLessonAccess(user, lessonId);
    const result = await submitPractice(user.id, lessonId, answer);
    if (result.passed) refreshClassroom(ref.courseSlug);
    return { ok: true, result };
  } catch (e) {
    return learnFailure("submitPracticeAction", e);
  }
}

// A seat can be booked before the session's lesson opens: a live class has a fixed date.
export async function bookLiveSessionAction(sessionId: string): Promise<LearnResult> {
  const user = await requireUser();
  try {
    await bookLiveSession(user, sessionId);
    revalidatePath("/live");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    return learnFailure("bookLiveSessionAction", e);
  }
}

export async function cancelBookingAction(sessionId: string): Promise<LearnResult> {
  const user = await requireUser();
  try {
    await cancelBooking(user.id, sessionId);
    revalidatePath("/live");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    return learnFailure("cancelBookingAction", e);
  }
}
