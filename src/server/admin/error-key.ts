import { Prisma } from "@prisma/client";
import type { MessageKey } from "@/lib/i18n/en";
import type { CourseErrorCode } from "@/server/courses/errors";
import { CourseError } from "@/server/courses/errors";
import { CLASS_KEYS, ClassError } from "@/server/classes/errors";
import { LearnError, type LearnErrorCode } from "@/server/learning/errors";
import type { OrderErrorCode } from "@/server/payments/errors";
import { OrderError } from "@/server/payments/errors";

const COURSE_KEYS: Record<CourseErrorCode, MessageKey> = {
  NOT_FOUND: "admin.error.notFound",
  NO_LESSONS: "admin.error.noLessons",
  HAS_ENROLLMENTS: "admin.error.hasEnrollments",
  INVALID_INPUT: "admin.error.invalidInput",
  NOT_READY: "builder.error.notReady",
  CONFLICT: "builder.error.conflict",
};

const ORDER_KEYS: Record<OrderErrorCode, MessageKey> = {
  NOT_FOUND: "admin.error.notFound",
  ALREADY_ENROLLED: "admin.error.alreadyEnrolled",
  COURSE_UNAVAILABLE: "admin.error.courseUnavailable",
  ORDER_CANCELLED: "admin.error.orderCancelled",
  ALREADY_PAID: "admin.error.alreadyPaid",
  COUPON_INVALID: "enroll.error.coupon",
  COUPON_EXISTS: "admin.error.couponExists",
};

const LEARN_KEYS: Record<LearnErrorCode, MessageKey> = {
  NOT_FOUND: "admin.error.notFound",
  FORBIDDEN: "admin.error.notFound",
  INVALID_INPUT: "admin.error.invalidInput",
  VIDEO_STATE: "admin.error.videoState",
  LOCKED: "error.generic",
  NOT_FINISHED: "error.generic",
  SESSION_FULL: "error.generic",
  ALREADY_BOOKED: "error.generic",
  SESSION_CLOSED: "error.generic",
  ALREADY_GRADED: "error.generic",
  TIME_UP: "error.generic",
  TOO_MANY: "error.generic",
};

/** Prisma P2028: transaction timed out / could not start under contention. Worth retrying. */
function isTransactionBusy(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2028";
}

/** Maps any thrown value to a translatable message key; unknown errors become the generic one. */
export function adminErrorKey(e: unknown): MessageKey {
  if (e instanceof CourseError) return COURSE_KEYS[e.code];
  if (e instanceof OrderError) return ORDER_KEYS[e.code];
  if (e instanceof LearnError) return LEARN_KEYS[e.code];
  if (e instanceof ClassError) return CLASS_KEYS[e.code];
  if (isTransactionBusy(e)) return "error.busy";
  return "error.generic";
}

/** True for errors that are an expected, already-translated outcome (nothing to log). */
export function isExpectedAdminError(e: unknown): boolean {
  return e instanceof CourseError || e instanceof OrderError || e instanceof LearnError || e instanceof ClassError;
}

/** Every key an admin form or button can show, so server pages can pass translations to client components. */
export const ADMIN_ERROR_KEYS: readonly MessageKey[] = [
  ...new Set<MessageKey>([...Object.values(COURSE_KEYS), ...Object.values(ORDER_KEYS), ...Object.values(LEARN_KEYS), ...Object.values(CLASS_KEYS), "class.error.notPublished", "admin.error.quizFormat", "admin.error.cardFormat", "error.busy", "error.generic"]),
];
