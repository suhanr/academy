/**
 * Whether the course page shows "awaiting payment" instead of the enroll button.
 * A pending order on a course that has since become free must not block enrolling:
 * createOrder cancels the stale order and enrolls for free.
 */
export function showPendingNotice(hasPendingOrder: boolean, priceBdt: number): boolean {
  return hasPendingOrder && priceBdt > 0;
}
