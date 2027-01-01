"use server";

// Student portal actions. Every export is a public HTTP endpoint: export ONLY async functions;
// `requireUser()` runs FIRST; the acting user always comes from the session.

import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/lib/i18n/en";
import { requireUser } from "@/server/auth/guards";
import { readSessionToken } from "@/server/auth/cookies";
import { revokeDevice } from "@/server/auth/session";
import { requireLessonAccess } from "@/server/learning/access";
import { learnErrorKey } from "@/server/learning/error-key";
import { LearnError } from "@/server/learning/errors";
import { logUnexpected } from "@/server/log";
import { changePassword, updateName } from "./account";
import { submitAssignment } from "./assignments";
import { recordStudyTime } from "./time";

export type PortalResult = { ok: true } | { ok: false; error: MessageKey };

function fail(action: string, e: unknown): { ok: false; error: MessageKey } {
  if (!(e instanceof LearnError)) logUnexpected(action, e);
  return { ok: false, error: learnErrorKey(e) };
}

/** Heartbeat from an open, visible lesson page: adds a minute of study time for today. */
export async function recordStudyAction(lessonId: string): Promise<PortalResult> {
  const user = await requireUser();
  try {
    await requireLessonAccess(user, lessonId);
    await recordStudyTime(user.id);
    return { ok: true };
  } catch (e) {
    return fail("recordStudyAction", e);
  }
}

export async function submitAssignmentAction(assignmentId: string, form: FormData): Promise<PortalResult> {
  const user = await requireUser();
  if (typeof assignmentId !== "string" || assignmentId.length === 0 || assignmentId.length > 64) return { ok: false, error: "learn.error.invalid" };
  const body = form.get("body");
  try {
    await submitAssignment(user, assignmentId, typeof body === "string" ? body : "");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/portal", "layout");
    return { ok: true };
  } catch (e) {
    return fail("submitAssignmentAction", e);
  }
}

export async function updateProfileAction(form: FormData): Promise<PortalResult> {
  const user = await requireUser();
  const name = form.get("name");
  try {
    await updateName(user.id, typeof name === "string" ? name : "");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail("updateProfileAction", e);
  }
}

export async function changePasswordAction(form: FormData): Promise<PortalResult> {
  const user = await requireUser();
  const current = form.get("current");
  const next = form.get("next");
  if (typeof current !== "string" || typeof next !== "string" || current.length > 1000 || next.length > 1000) {
    return { ok: false, error: "learn.error.invalid" };
  }
  try {
    const outcome = await changePassword(user.id, current, next, await readSessionToken());
    if (outcome === "WRONG_CURRENT") return { ok: false, error: "portal.error.wrongPassword" };
    if (outcome === "RATE_LIMITED") return { ok: false, error: "auth.tooManyAttempts" };
    if (outcome === "WEAK") return { ok: false, error: "auth.weakPassword" };
    return { ok: true };
  } catch (e) {
    return fail("changePasswordAction", e);
  }
}

/** Signs one of the user's other devices out. */
export async function revokeDeviceAction(sessionId: string): Promise<PortalResult> {
  const user = await requireUser();
  try {
    if (!(await revokeDevice(user.id, sessionId))) return { ok: false, error: "learn.error.notFound" };
    revalidatePath("/dashboard/profile");
    revalidatePath("/portal/profile");
    return { ok: true };
  } catch (e) {
    return fail("revokeDeviceAction", e);
  }
}
