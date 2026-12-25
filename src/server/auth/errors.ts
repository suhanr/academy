export type AuthErrorCode =
  | "INVALID_INPUT"
  | "EMAIL_TAKEN"
  | "WEAK_PASSWORD"
  | "INVALID_TOKEN"
  | "INVALID_CREDENTIALS"
  | "EMAIL_NOT_VERIFIED"
  | "RATE_LIMITED"
  | "MAIL_UNAVAILABLE"
  | "WRONG_PASSWORD"
  | "WRONG_CODE"
  | "CHALLENGE_EXPIRED";

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AuthError";
    this.code = code;
  }
}
