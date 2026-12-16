export type OrderErrorCode =
  | "NOT_FOUND"
  | "ALREADY_ENROLLED"
  | "COURSE_UNAVAILABLE"
  | "ORDER_CANCELLED"
  | "ALREADY_PAID"
  | "COUPON_INVALID"
  | "COUPON_EXISTS";

export class OrderError extends Error {
  readonly code: OrderErrorCode;

  constructor(code: OrderErrorCode, message?: string) {
    super(message ?? code);
    this.name = "OrderError";
    this.code = code;
  }
}
