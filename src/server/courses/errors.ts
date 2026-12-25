export type CourseErrorCode =
  | "NOT_FOUND"
  | "NO_LESSONS"
  | "NOT_READY"
  | "HAS_ENROLLMENTS"
  | "INVALID_INPUT"
  /** Someone (another tab) changed it since this copy was loaded. */
  | "CONFLICT";

export class CourseError extends Error {
  readonly code: CourseErrorCode;

  constructor(code: CourseErrorCode, message?: string) {
    super(message ?? code);
    this.name = "CourseError";
    this.code = code;
  }
}
