import type { MessageKey } from "@/lib/i18n/en";
import { AuthError, type AuthErrorCode } from "./errors";

const KEYS: Record<AuthErrorCode, MessageKey> = {
  INVALID_INPUT: "auth.invalidInput",
  EMAIL_TAKEN: "auth.emailTaken",
  WEAK_PASSWORD: "auth.weakPassword",
  INVALID_TOKEN: "auth.invalidToken",
  INVALID_CREDENTIALS: "auth.invalidCredentials",
  EMAIL_NOT_VERIFIED: "auth.emailNotVerified",
  RATE_LIMITED: "auth.tooManyAttempts",
  MAIL_UNAVAILABLE: "auth.mailUnavailable",
  WRONG_PASSWORD: "security.error.wrongPassword",
  WRONG_CODE: "security.error.wrongCode",
  CHALLENGE_EXPIRED: "security.error.expired",
};

/** Maps any thrown value to a translatable message key; unknown errors become the generic one. */
export function authErrorKey(e: unknown): MessageKey {
  return e instanceof AuthError ? KEYS[e.code] : "error.generic";
}

/** Every key an auth form can show, so a server page can pass translations to a client form. */
export const AUTH_FORM_ERROR_KEYS: readonly MessageKey[] = [
  ...new Set<MessageKey>([...Object.values(KEYS), "auth.passwordMismatch", "error.generic"]),
];
