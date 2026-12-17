export type LearnErrorCode =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "QUIZ_NOT_PASSED"
  | "SESSION_FULL"
  | "ALREADY_BOOKED"
  | "SESSION_CLOSED"
  | "VIDEO_STATE"
  | "ALREADY_GRADED"
  | "TIME_UP"
  | "TOO_MANY";

export class LearnError extends Error {
  readonly code: LearnErrorCode;

  constructor(code: LearnErrorCode, message?: string) {
    super(message ?? code);
    this.name = "LearnError";
    this.code = code;
  }
}
