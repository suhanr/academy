import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { OrderError } from "./errors";

/** Codes are stored and compared in upper case, without spaces. */
export function normalizeCouponCode(code: string): string {
  return code.replace(/\s+/g, "").toUpperCase();
}

const couponSchema = z
  .object({
    code: z.string().transform(normalizeCouponCode).pipe(z.string().regex(/^[A-Z0-9_-]{3,30}$/)),
    percentOff: z.number().int().min(1).max(100).nullable(),
    amountOffBdt: z.number().int().min(1).max(10_000_000).nullable(),
    courseId: z.string().max(100).nullable(),
    maxUses: z.number().int().min(1).max(1_000_000).nullable(),
    expiresAt: z.date().nullable(),
  })
  .refine((c) => (c.percentOff === null) !== (c.amountOffBdt === null));
export type CouponInput = z.input<typeof couponSchema>;

export async function createCoupon(input: CouponInput, actorId: string): Promise<string> {
  const parsed = couponSchema.safeParse(input);
  if (!parsed.success) throw new OrderError("COUPON_INVALID");
  try {
    const row = await db.coupon.create({ data: parsed.data });
    await recordAudit({ actorId, action: "coupon.create", entityType: "Coupon", entityId: row.id, meta: { code: row.code } });
    return row.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new OrderError("COUPON_EXISTS");
    throw e;
  }
}

export async function setCouponActive(id: string, active: boolean, actorId: string): Promise<void> {
  const { count } = await db.coupon.updateMany({ where: { id }, data: { active } });
  if (count === 0) throw new OrderError("NOT_FOUND");
  await recordAudit({ actorId, action: active ? "coupon.enable" : "coupon.disable", entityType: "Coupon", entityId: id });
}

/** Deletes a coupon. Orders that used it keep their price and discount; only the link is cleared. */
export async function deleteCoupon(id: string, actorId: string): Promise<void> {
  const { count } = await db.coupon.deleteMany({ where: { id } });
  if (count > 0) await recordAudit({ actorId, action: "coupon.delete", entityType: "Coupon", entityId: id });
}

export type CouponRow = {
  id: string;
  code: string;
  percentOff: number | null;
  amountOffBdt: number | null;
  courseTitle: string | null;
  maxUses: number | null;
  uses: number;
  expiresAt: Date | null;
  active: boolean;
};

export async function listCoupons(): Promise<CouponRow[]> {
  const rows = await db.coupon.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      code: true,
      percentOff: true,
      amountOffBdt: true,
      maxUses: true,
      expiresAt: true,
      active: true,
      course: { select: { title: true } },
      _count: { select: { orders: { where: { status: { not: "CANCELLED" } } } } },
    },
  });
  return rows.map(({ course, _count, ...r }) => ({ ...r, courseTitle: course?.title ?? null, uses: _count.orders }));
}

/** Price after the coupon: never below zero. */
export function discountFor(coupon: { percentOff: number | null; amountOffBdt: number | null }, priceBdt: number): number {
  const raw = coupon.percentOff !== null ? Math.floor((priceBdt * coupon.percentOff) / 100) : (coupon.amountOffBdt ?? 0);
  return Math.min(priceBdt, Math.max(0, raw));
}

/**
 * Looks up a code for a course inside an order transaction (the caller holds the user lock) and
 * returns the coupon id and the discount. Unknown, disabled, expired, used-up or wrong-course
 * codes all fail the same way, so codes cannot be probed for details.
 */
export async function resolveCoupon(
  tx: Prisma.TransactionClient,
  rawCode: string,
  course: { id: string; priceBdt: number },
  now: Date = new Date(),
): Promise<{ couponId: string; discountBdt: number }> {
  const code = normalizeCouponCode(rawCode);
  const coupon = code ? await tx.coupon.findUnique({ where: { code } }) : null;
  if (!coupon || !coupon.active) throw new OrderError("COUPON_INVALID");
  if (coupon.expiresAt && coupon.expiresAt.getTime() <= now.getTime()) throw new OrderError("COUPON_INVALID");
  if (coupon.courseId && coupon.courseId !== course.id) throw new OrderError("COUPON_INVALID");
  if (coupon.maxUses !== null) {
    // Lock the coupon row so two buyers cannot take the last use at once.
    await tx.$queryRaw`SELECT id FROM "Coupon" WHERE id = ${coupon.id} FOR UPDATE`;
    const uses = await tx.order.count({ where: { couponId: coupon.id, status: { not: "CANCELLED" } } });
    if (uses >= coupon.maxUses) throw new OrderError("COUPON_INVALID");
  }
  return { couponId: coupon.id, discountBdt: discountFor(coupon, course.priceBdt) };
}
