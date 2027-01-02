import type { Order, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { PAY_METHODS } from "@/lib/pay";
import { normalizeAccount, normalizePhone, normalizeReference, normalizeRocket, normalizeTrx, toAsciiDigits } from "@/lib/phone";
import { recordAudit } from "@/server/audit";
import { lockUser } from "@/server/enrollment/service";
import { resolveCoupon } from "@/server/payments/coupons";
import { ClassError } from "./errors";
import { lockSlot, seatsTaken } from "./slots";

// From picking a slot to sitting in it. Lock order everywhere: user, slot, order. The price always
// comes from the course row, never from the caller; the acting user comes from the session.

/** A seat without a TrxID is kept this long. */
export const HOLD_MS = 24 * 60 * 60 * 1000;

const pendingOf = (tx: Prisma.TransactionClient, userId: string, courseId?: string) =>
  tx.order.findFirst({ where: { userId, status: "PENDING", batchId: { not: null }, ...(courseId ? { courseId } : {}) }, orderBy: { createdAt: "desc" } });

/**
 * Keeps a seat in a slot for 24 hours. Somebody who is already waiting moves over to the new slot
 * (their payment, if any, goes with them); a coupon re-prices the order. Nothing to pay: in at once.
 */
export async function placeOrder(userId: string, batchId: string, couponCode?: string, now: Date = new Date()): Promise<Order> {
  return db.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) throw new ClassError("NOT_FOUND");
    await lockSlot(tx, batchId);
    const slot = await tx.batch.findUniqueOrThrow({ where: { id: batchId }, select: { open: true, seats: true, course: { select: { id: true, kind: true, status: true, priceBdt: true } } } });
    const { course } = slot;
    if (!slot.open || course.kind !== "LIVE" || course.status !== "PUBLISHED") throw new ClassError("SLOT_CLOSED");
    if (await tx.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } }, select: { id: true } })) throw new ClassError("ALREADY_IN");
    if ((await seatsTaken(tx, batchId, now, userId)) >= slot.seats) throw new ClassError("SLOT_FULL");

    const known = await pendingOf(tx, userId, course.id);
    const coupon = couponCode && course.priceBdt > 0 ? await resolveCoupon(tx, couponCode, course, now) : null;
    // Who has written a TrxID has paid the price of that day; it does not change under them.
    const price = known?.gatewayRef && !coupon
      ? { amountBdt: known.amountBdt, discountBdt: known.discountBdt, couponId: known.couponId }
      : coupon
        ? { amountBdt: course.priceBdt - coupon.discountBdt, discountBdt: coupon.discountBdt, couponId: coupon.couponId }
        : known?.couponId
          ? { amountBdt: known.amountBdt, discountBdt: known.discountBdt, couponId: known.couponId }
          : { amountBdt: course.priceBdt, discountBdt: 0, couponId: null };
    const data = { ...price, batchId, heldUntil: new Date(now.getTime() + HOLD_MS) };
    const order = known
      ? await tx.order.update({ where: { id: known.id }, data })
      : await tx.order.create({ data: { ...data, userId, courseId: course.id, status: "PENDING", gateway: "manual" } });
    if (order.amountBdt > 0) return order;

    await tx.enrollment.create({ data: { userId, courseId: course.id, batchId, orderId: order.id, source: coupon || order.couponId ? "PAID" : "FREE" } });
    return tx.order.update({ where: { id: order.id }, data: { status: "PAID", paidAt: now, gateway: order.couponId ? "coupon" : "free" } });
  });
}

const SENDER = { bkash: normalizePhone, nagad: normalizePhone, rocket: normalizeRocket, bank: normalizeAccount };
const paymentSchema = z
  .object({ method: z.enum(PAY_METHODS), from: z.string().max(40), trx: z.string().max(60) })
  .transform(({ method, ...v }, ctx) => {
    const from = SENDER[method](v.from);
    const trx = (method === "bank" ? normalizeReference : normalizeTrx)(v.trx);
    return from && trx ? { method, from, trx } : (ctx.addIssue("payment"), z.NEVER);
  });

/** What the student writes after sending the money. From here on the seat waits for the owner's answer. */
export async function submitPayment(userId: string, input: z.input<typeof paymentSchema>, now: Date = new Date()): Promise<void> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) throw new ClassError("INVALID_INPUT");
  const { method, from, trx } = parsed.data;
  await db.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) throw new ClassError("NOT_FOUND");
    const order = await pendingOf(tx, userId);
    if (!order?.batchId) throw new ClassError("NO_ORDER");
    await lockSlot(tx, order.batchId);
    const { seats } = await tx.batch.findUniqueOrThrow({ where: { id: order.batchId }, select: { seats: true } });
    // Late, and the slot has filled up meanwhile: the seat has to be another one.
    if (!order.gatewayRef && (await seatsTaken(tx, order.batchId, now, userId)) >= seats) throw new ClassError("SLOT_FULL");
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`trx:${trx}`}))`;
    const used = await tx.order.findFirst({ where: { gatewayRef: trx, id: { not: order.id }, status: { not: "CANCELLED" } }, select: { id: true } });
    if (used) throw new ClassError("TRX_USED");
    await tx.order.update({ where: { id: order.id }, data: { gatewayRef: trx, payMethod: method, payFrom: from, submittedAt: now, rejectedAt: null } });
  });
}

/** The owner could not find this payment. The student sees that and writes the TrxID again; the seat is held another day. */
export async function rejectPayment(orderId: string, actorId: string, now: Date = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING", gatewayRef: { not: null }, batchId: { not: null } },
      data: { gatewayRef: null, submittedAt: null, rejectedAt: now, heldUntil: new Date(now.getTime() + HOLD_MS) },
    });
    if (count === 0) throw new ClassError("NOT_FOUND");
    await recordAudit({ actorId, action: "order.reject", entityType: "Order", entityId: orderId }, tx);
  });
}

/** Another slot for somebody who is in. The owner may also overfill a slot this way. */
export async function moveLearner(userId: string, batchId: string, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const slot = await tx.batch.findUnique({ where: { id: batchId }, select: { courseId: true } });
    if (!slot) throw new ClassError("NOT_FOUND");
    const { count } = await tx.enrollment.updateMany({ where: { userId, courseId: slot.courseId }, data: { batchId } });
    if (count === 0) throw new ClassError("NOT_FOUND");
    await recordAudit({ actorId, action: "learner.move", entityType: "User", entityId: userId, meta: { batchId } }, tx);
  });
}

/** Takes somebody out of the course (after a refund, say). The account and the payment stay on record. */
export async function removeLearner(userId: string, courseId: string, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const { count } = await tx.enrollment.deleteMany({ where: { userId, courseId, course: { kind: "LIVE" } } });
    if (count === 0) throw new ClassError("NOT_FOUND");
    await recordAudit({ actorId, action: "learner.remove", entityType: "User", entityId: userId, meta: { courseId } }, tx);
  });
}

export type Admission = {
  orderId: string; name: string; email: string; phone: string | null; occupation: string; district: string;
  slot: string; slotId: string; amountBdt: number; discountBdt: number; couponCode: string | null;
  status: "PENDING" | "PAID" | "CANCELLED"; method: string | null; from: string | null; trx: string | null;
  submittedAt: Date | null; rejectedAt: Date | null; heldUntil: Date | null; createdAt: Date; paidAt: Date | null;
};
/** "check": a TrxID waits for the owner. "waiting": no payment yet. */
export const ADMISSION_VIEWS = ["check", "waiting", "paid", "cancelled"] as const;
export type AdmissionView = (typeof ADMISSION_VIEWS)[number];

const VIEW: Record<AdmissionView, Prisma.OrderWhereInput> = {
  check: { status: "PENDING", gatewayRef: { not: null } },
  waiting: { status: "PENDING", gatewayRef: null },
  paid: { status: "PAID" },
  cancelled: { status: "CANCELLED" },
};

export async function countAdmissions(): Promise<Record<"check" | "waiting", number>> {
  const [check, waiting] = await Promise.all([db.order.count({ where: { batchId: { not: null }, ...VIEW.check } }), db.order.count({ where: { batchId: { not: null }, ...VIEW.waiting } })]);
  return { check, waiting };
}

export async function listAdmissions(view: AdmissionView, { q = "", page = 1, size = 25 }: { q?: string; page?: number; size?: number } = {}): Promise<{ rows: Admission[]; total: number }> {
  const text = q.trim();
  const like = { contains: text, mode: "insensitive" } as const;
  const where: Prisma.OrderWhereInput = {
    batchId: { not: null },
    AND: [VIEW[view], ...(text ? [{ OR: [{ user: { name: like } }, { user: { email: like } }, { user: { phone: { contains: normalizePhone(text) ?? toAsciiDigits(text) } } }, { gatewayRef: { contains: toAsciiDigits(text).replace(/\s+/g, "").toUpperCase() } }] }] : [])],
  };
  const [rows, total] = await Promise.all([
    db.order.findMany({
      where,
      // Payments to check: who has waited longest comes first.
      orderBy: view === "check" ? [{ submittedAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * size,
      take: size,
      include: { user: { select: { name: true, email: true, phone: true, occupation: true, district: true } }, batch: { select: { id: true, name: true } }, coupon: { select: { code: true } } },
    }),
    db.order.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((o) => ({
      ...o.user, orderId: o.id, slot: o.batch!.name, slotId: o.batch!.id, amountBdt: o.amountBdt, discountBdt: o.discountBdt, couponCode: o.coupon?.code ?? null,
      status: o.status, method: o.payMethod, from: o.payFrom, trx: o.gatewayRef, submittedAt: o.submittedAt, rejectedAt: o.rejectedAt, heldUntil: o.heldUntil, createdAt: o.createdAt, paidAt: o.paidAt,
    })),
  };
}
