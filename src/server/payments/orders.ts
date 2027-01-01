import type { Order, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { lockUser } from "@/server/enrollment/service";
import { resolveCoupon } from "./coupons";
import { OrderError } from "./errors";

export { OrderError } from "./errors";

// No function here takes an amount from the caller: the price is always read
// from the course row inside the transaction and snapshotted on the order.
// None of them check roles either; admin-only callers must do that themselves.

async function lockOrder(tx: Prisma.TransactionClient, orderId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
  return rows.length > 0;
}

export async function getPendingOrder(userId: string, courseId: string): Promise<Order | null> {
  return db.order.findFirst({
    where: { userId, courseId, status: "PENDING" },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Starts checkout. Serialised per user (row lock on the user), so concurrent
 * calls never create two PENDING orders for one course: later callers get the
 * first one back. A free course is enrolled immediately via an already-PAID
 * order (gateway "free"). An existing PENDING order keeps its original price
 * snapshot even if the course price changed since, unless a coupon code is given: then the pending
 * order is re-priced with the coupon. A coupon that brings the price to zero enrolls at once
 * (gateway "coupon").
 */
export async function createOrder(userId: string, courseId: string, couponCode?: string): Promise<Order> {
  return db.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) throw new OrderError("NOT_FOUND", "user not found");

    const course = await tx.course.findUnique({
      where: { id: courseId },
      select: { id: true, kind: true, status: true, priceBdt: true },
    });
    // A live course is entered by admission to a slot, never from here.
    if (!course || course.kind !== "VIDEO" || course.status !== "PUBLISHED") throw new OrderError("COURSE_UNAVAILABLE");

    const enrolled = await tx.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true },
    });
    if (enrolled) throw new OrderError("ALREADY_ENROLLED");

    const coupon = couponCode && course.priceBdt > 0 ? await resolveCoupon(tx, couponCode, course) : null;
    const amountBdt = course.priceBdt - (coupon?.discountBdt ?? 0);

    if (coupon && amountBdt === 0) {
      await tx.order.updateMany({
        where: { userId, courseId, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
      const order = await tx.order.create({
        data: { userId, courseId, amountBdt: 0, status: "PAID", gateway: "coupon", paidAt: new Date(), couponId: coupon.couponId, discountBdt: coupon.discountBdt },
      });
      await tx.enrollment.create({ data: { userId, courseId, source: "PAID", orderId: order.id } });
      return order;
    }

    if (course.priceBdt === 0) {
      // A PENDING order left over from when the course still cost money is
      // superseded by the free enrollment.
      await tx.order.updateMany({
        where: { userId, courseId, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
      const order = await tx.order.create({
        data: { userId, courseId, amountBdt: 0, status: "PAID", gateway: "free", paidAt: new Date() },
      });
      await tx.enrollment.create({ data: { userId, courseId, source: "FREE", orderId: order.id } });
      return order;
    }

    const pending = await tx.order.findFirst({
      where: { userId, courseId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
    });
    if (pending && !coupon) return pending;
    if (pending && coupon) {
      return tx.order.update({
        where: { id: pending.id },
        data: { amountBdt, couponId: coupon.couponId, discountBdt: coupon.discountBdt },
      });
    }

    return tx.order.create({
      data: {
        userId,
        courseId,
        amountBdt,
        status: "PENDING",
        gateway: "manual",
        ...(coupon ? { couponId: coupon.couponId, discountBdt: coupon.discountBdt } : {}),
      },
    });
  });
}

/**
 * Marks an order paid and enrolls the buyer, in one transaction. Idempotent and
 * safe under concurrency: the user and order rows are locked, a PAID order is
 * returned unchanged (no second enrollment or audit row). If the buyer is
 * already enrolled (e.g. added manually before paying) that enrollment is kept
 * as is and only linked to this order when it has none; the order still becomes
 * PAID. `actorId` is null for gateway callbacks (no audit row then).
 */
export async function markOrderPaid(orderId: string, actorId: string | null, gatewayRef?: string): Promise<Order> {
  return db.$transaction(async (tx) => {
    // Lock order is user first, then order (same as createOrder).
    const found = await tx.order.findUnique({ where: { id: orderId }, select: { userId: true } });
    if (!found) throw new OrderError("NOT_FOUND", "order not found");
    await lockUser(tx, found.userId);
    if (!(await lockOrder(tx, orderId))) throw new OrderError("NOT_FOUND", "order not found");

    // Re-read under the lock: a concurrent call may have just finished.
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status === "PAID") return order;
    if (order.status === "CANCELLED") throw new OrderError("ORDER_CANCELLED");

    const paid = await tx.order.update({
      where: { id: orderId },
      data: { status: "PAID", paidAt: new Date(), ...(gatewayRef !== undefined ? { gatewayRef } : {}) },
    });

    const existing = await tx.enrollment.findUnique({
      where: { userId_courseId: { userId: order.userId, courseId: order.courseId } },
    });
    if (!existing) {
      await tx.enrollment.create({
        data: { userId: order.userId, courseId: order.courseId, source: "PAID", orderId, batchId: order.batchId },
      });
    } else if (existing.orderId === null) {
      await tx.enrollment.update({ where: { id: existing.id }, data: { orderId, ...(order.batchId ? { batchId: order.batchId } : {}) } });
    }

    if (actorId !== null) {
      await recordAudit(
        {
          actorId,
          action: "order.paid",
          entityType: "Order",
          entityId: orderId,
          meta: { userId: order.userId, courseId: order.courseId, amountBdt: order.amountBdt },
        },
        tx,
      );
    }
    return paid;
  });
}

/** Cancels a PENDING order. PAID orders cannot be cancelled; CANCELLED is returned unchanged. */
export async function cancelOrder(orderId: string, actorId: string): Promise<Order> {
  return db.$transaction(async (tx) => {
    if (!(await lockOrder(tx, orderId))) throw new OrderError("NOT_FOUND", "order not found");
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status === "PAID") throw new OrderError("ALREADY_PAID");
    if (order.status === "CANCELLED") return order;

    const cancelled = await tx.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
    await recordAudit(
      {
        actorId,
        action: "order.cancel",
        entityType: "Order",
        entityId: orderId,
        meta: { userId: order.userId, courseId: order.courseId },
      },
      tx,
    );
    return cancelled;
  });
}
