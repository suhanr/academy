export type CourseErrorCode =
  | "NOT_FOUND"
  | "NO_LESSONS"
  | "HAS_ENROLLMENTS"
  | "INVALID_INPUT"
  | "INVALID_ORDER";

export class CourseError extends Error {
  readonly code: CourseErrorCode;

  constructor(code: CourseErrorCode, message?: string) {
    super(message ?? code);
    this.name = "CourseError";
    this.code = code;
  }
}
