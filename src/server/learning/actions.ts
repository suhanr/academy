"use server";

// Student-facing server actions. Every export is a public HTTP endpoint: export ONLY async
// functions; `requireUser()` runs FIRST; the acting user always comes from the session; lesson and
// session access is re-checked on the server for every call.

import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/lib/i18n/en";
import { requireUser } from "@/server/auth/guards";
import { logUnexpected } from "@/server/log";
import { requireLessonAccess } from "./access";
import { learnErrorKey } from "./error-key";
import { LearnError } from "./errors";
import { bookLiveSession, cancelBooking } from "./live";
import { completeLesson, savePosition } from "./progress";
import { startQuiz, submitQuiz, type QuizResult, type QuizTimer } from "./quiz";

export type LearnResult<T extends object = Record<never, never>> = ({ ok: true } & T) | { ok: false; error: MessageKey };

function fail(action: string, e: unknown): { ok: false; error: MessageKey } {
  if (!(e instanceof LearnError)) logUnexpected(action, e);
  return { ok: false, error: learnErrorKey(e) };
}

const INVALID = { ok: false, error: "learn.error.invalid" } as const;

export async function savePositionAction(lessonId: string, positionSec: number): Promise<LearnResult> {
  const user = await requireUser();
  if (typeof positionSec !== "number") return INVALID;
  try {
    await requireLessonAccess(user, lessonId);
    await savePosition(user.id, lessonId, positionSec);
    return { ok: true };
  } catch (e) {
    return fail("savePositionAction", e);
  }
}

export async function completeLessonAction(lessonId: string): Promise<LearnResult> {
  const user = await requireUser();
  try {
    const ref = await requireLessonAccess(user, lessonId);
    await completeLesson(user.id, lessonId);
    revalidatePath(`/learn/${ref.courseSlug}`, "layout");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    return fail("completeLessonAction", e);
  }
}

export async function submitQuizAction(lessonId: string, answers: number[]): Promise<LearnResult<{ result: QuizResult }>> {
  const user = await requireUser();
  try {
    const ref = await requireLessonAccess(user, lessonId);
    const result = await submitQuiz(user.id, lessonId, answers);
    revalidatePath(`/learn/${ref.courseSlug}`, "layout");
    revalidatePath("/dashboard");
    return { ok: true, result };
  } catch (e) {
    return fail("submitQuizAction", e);
  }
}

/** Starts (or resumes) a timed quiz and returns the seconds left on the server's clock. */
export async function startQuizAction(lessonId: string): Promise<LearnResult<{ timer: QuizTimer | null }>> {
  const user = await requireUser();
  try {
    await requireLessonAccess(user, lessonId);
    return { ok: true, timer: await startQuiz(user.id, lessonId) };
  } catch (e) {
    return fail("startQuizAction", e);
  }
}

export async function bookLiveSessionAction(sessionId: string): Promise<LearnResult> {
  const user = await requireUser();
  try {
    await bookLiveSession(user, sessionId);
    revalidatePath("/live");
    return { ok: true };
  } catch (e) {
    return fail("bookLiveSessionAction", e);
  }
}

export async function cancelBookingAction(sessionId: string): Promise<LearnResult> {
  const user = await requireUser();
  try {
    await cancelBooking(user.id, sessionId);
    revalidatePath("/live");
    return { ok: true };
  } catch (e) {
    return fail("cancelBookingAction", e);
  }
}
