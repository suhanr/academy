import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/lib/i18n/en";
import { logUnexpected } from "@/server/log";
import { learnErrorKey } from "./error-key";
import { LearnError } from "./errors";

/** Turns a failure inside a student action into its message; anything unexpected is logged. */
export function learnFailure(action: string, e: unknown): { ok: false; error: MessageKey } {
  if (!(e instanceof LearnError)) logUnexpected(action, e);
  // The trainer locked, moved or deleted the lesson while the student was on it: the answer then
  // brings the fresh page along, which says what to do next.
  else if (e.code === "LOCKED" || e.code === "NOT_FOUND") revalidatePath("/learn/[slug]", "layout");
  return { ok: false, error: learnErrorKey(e) };
}

/** A step forward changes the classroom's lesson list and the dashboard. */
export function refreshClassroom(courseSlug: string): void {
  revalidatePath(`/learn/${courseSlug}`, "layout");
  revalidatePath("/dashboard");
}
