import { Prisma } from "@prisma/client";
import type { MessageKey } from "@/lib/i18n/en";
import { OrderError } from "@/server/payments/errors";

/** Every key the enroll button can show, so the server page can pass translations to the client component. */
export const ENROLL_ERROR_KEYS: readonly MessageKey[] = [
  "enroll.error.courseUnavailable",
  "enroll.error.invalid",
  "enroll.error.coupon",
  "error.busy",
  "error.generic",
];

/** Prisma P2028: transaction timed out / could not start under contention. Worth retrying. */
function isTransactionBusy(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2028";
}

/** True for errors that are an expected, already-translated outcome (nothing to log). */
export function isExpectedEnrollError(e: unknown): boolean {
  return e instanceof OrderError || isTransactionBusy(e);
}

export function enrollErrorKey(e: unknown): MessageKey {
  if (e instanceof OrderError && e.code === "COURSE_UNAVAILABLE") return "enroll.error.courseUnavailable";
  if (e instanceof OrderError && e.code === "COUPON_INVALID") return "enroll.error.coupon";
  if (isTransactionBusy(e)) return "error.busy";
  return "error.generic";
}
