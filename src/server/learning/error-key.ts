import { Prisma } from "@prisma/client";
import type { MessageKey } from "@/lib/i18n/en";
import { LearnError, type LearnErrorCode } from "./errors";

const KEYS: Record<LearnErrorCode, MessageKey> = {
  NOT_FOUND: "learn.error.notFound",
  FORBIDDEN: "learn.error.notFound",
  INVALID_INPUT: "learn.error.invalid",
  LOCKED: "classroom.error.locked",
  NOT_FINISHED: "classroom.error.notFinished",
  SESSION_FULL: "live.error.full",
  ALREADY_BOOKED: "live.error.already",
  SESSION_CLOSED: "live.error.closed",
  VIDEO_STATE: "learn.error.invalid",
  ALREADY_GRADED: "portal.error.graded",
  TIME_UP: "learn.error.timeUp",
  TOO_MANY: "study.error.tooMany",
};

/** Every key a learner-facing control can show, for passing translations to client components. */
export const LEARN_ERROR_KEYS: readonly MessageKey[] = [...new Set<MessageKey>([...Object.values(KEYS), "error.busy", "error.generic"])];

export function learnErrorKey(e: unknown): MessageKey {
  if (e instanceof LearnError) return KEYS[e.code];
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2028") return "error.busy";
  return "error.generic";
}

export function learnErrors(t: (key: MessageKey) => string): Record<string, string> {
  return Object.fromEntries(LEARN_ERROR_KEYS.map((k) => [k, t(k)]));
}
