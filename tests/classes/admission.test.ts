import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { defaultAuthDeps, login, registerUser, resetAuthRateLimits } from "@/server/auth/service";
import { countAdmissions, HOLD_MS, listAdmissions, moveLearner, placeOrder, rejectPayment, removeLearner, submitPayment } from "@/server/classes/admission";
import { saveLiveFacts } from "@/server/classes/course";
import { createSlot, updateSlot } from "@/server/classes/slots";
import { createCoupon } from "@/server/payments/coupons";
import { cancelOrder, markOrderPaid } from "@/server/payments/orders";
import { makeUser, resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";
import { liveSetup, NOW, slotInput } from "./helpers";

beforeEach(async () => {
  await resetDb();
  resetAuthRateLimits();
});
const later = (ms: number) => new Date(NOW.getTime() + ms);
const pay = (trx: string) => ({ method: "bkash" as const, from: "০১৭১২৩৪৫৬৭৮", trx });

describe("taking a seat", () => {
  it("asks the fee of the course, holds the seat 24 hours and opens nothing yet", async () => {
    const { slotId } = await liveSetup();
    const u = await makeUser();
    const order = await placeOrder(u.id, slotId, undefined, NOW);
    expect(order).toMatchObject({ amountBdt: 3500, status: "PENDING", batchId: slotId, heldUntil: later(HOLD_MS) });
    expect(await db.enrollment.count()).toBe(0);
  });

  it("gives the last seat to one of two who ask at the same moment", async () => {
    const { slotId } = await liveSetup({ seats: 1 });
    const [a, b] = await Promise.all([makeUser(), makeUser()]);
    const results = await Promise.allSettled([placeOrder(a.id, slotId, undefined, NOW), placeOrder(b.id, slotId, undefined, NOW)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "SLOT_FULL" } });
  });

  it("frees the seat after the hold, unless a TrxID is waiting", async () => {
    const { slotId } = await liveSetup({ seats: 1 });
    const [a, b, c] = await Promise.all([makeUser(), makeUser(), makeUser()]);
    await placeOrder(a.id, slotId, undefined, NOW);
    const after = later(HOLD_MS + 1);
    await placeOrder(b.id, slotId, undefined, after);
    await submitPayment(b.id, pay("BBB111222"), after);
    await expect(placeOrder(c.id, slotId, undefined, later(10 * HOLD_MS))).rejects.toMatchObject({ code: "SLOT_FULL" });
    // The first one pays too late: no seat, and no TrxID is swallowed.
    await expect(submitPayment(a.id, pay("AAA111222"), after)).rejects.toMatchObject({ code: "SLOT_FULL" });
    expect(await db.order.count({ where: { gatewayRef: "AAA111222" } })).toBe(0);
  });

  it("moves the one order to another slot instead of making a second, and keeps the price once paid", async () => {
    const { slotId, courseId, admin } = await liveSetup();
    const other = await createSlot(courseId, slotInput({ name: "সকালের ব্যাচ" }), admin.id, NOW);
    const u = await makeUser();
    const first = await placeOrder(u.id, slotId, undefined, NOW);
    await submitPayment(u.id, pay("CCC111222"), NOW);
    const course = await db.course.findUniqueOrThrow({ where: { id: courseId } });
    await saveLiveFacts(courseId, { ...course, priceBdt: 5000 }, admin.id);
    expect(await placeOrder(u.id, other, undefined, NOW)).toMatchObject({ id: first.id, batchId: other, amountBdt: 3500, gatewayRef: "CCC111222" });
    expect(await db.order.count()).toBe(1);
  });

  it("refuses a closed slot and somebody who is in already", async () => {
    const { slotId, admin } = await liveSetup();
    const u = await makeUser();
    const order = await placeOrder(u.id, slotId, undefined, NOW);
    await markOrderPaid(order.id, admin.id);
    await expect(placeOrder(u.id, slotId, undefined, NOW)).rejects.toMatchObject({ code: "ALREADY_IN" });
    await updateSlot(slotId, slotInput({ open: false }), admin.id, NOW);
    await expect(placeOrder((await makeUser()).id, slotId, undefined, NOW)).rejects.toMatchObject({ code: "SLOT_CLOSED" });
  });

  it("takes a coupon off the fee; one that covers everything lets the student in at once", async () => {
    const { slotId, admin, courseId } = await liveSetup();
    const base = { amountOffBdt: null, courseId, maxUses: null, expiresAt: null };
    await createCoupon({ ...base, code: "HALF", percentOff: 50 }, admin.id);
    await createCoupon({ ...base, code: "FREE", percentOff: 100 }, admin.id);
    const u = await makeUser();
    expect(await placeOrder(u.id, slotId, "half", NOW)).toMatchObject({ amountBdt: 1750, discountBdt: 1750 });
    // Changing nothing but the slot keeps the discount.
    expect(await placeOrder(u.id, slotId, undefined, NOW)).toMatchObject({ amountBdt: 1750 });
    await expect(placeOrder(u.id, slotId, "nope", NOW)).rejects.toMatchObject({ code: "COUPON_INVALID" });
    expect(await placeOrder(u.id, slotId, "FREE", NOW)).toMatchObject({ amountBdt: 0, status: "PAID" });
    expect(await db.enrollment.findFirst({ where: { userId: u.id } })).toMatchObject({ batchId: slotId });
  });
});

describe("paying", () => {
  it("reads the TrxID and number however they are typed and lets the owner confirm", async () => {
    const { slotId, admin } = await liveSetup();
    const u = await makeUser();
    const order = await placeOrder(u.id, slotId, undefined, NOW);
    await submitPayment(u.id, pay(" bgk৭ ab12c9 "), NOW);
    expect(await listAdmissions("check")).toMatchObject({ total: 1, rows: [{ trx: "BGK7AB12C9", from: "01712345678", method: "bkash", slotId }] });
    expect(await countAdmissions()).toEqual({ check: 1, waiting: 0 });
    expect((await listAdmissions("check", { q: "bgk7" })).total).toBe(1);
    expect((await listAdmissions("check", { q: "zzz" })).total).toBe(0);
    await markOrderPaid(order.id, admin.id);
    expect(await db.enrollment.findFirst({ where: { userId: u.id } })).toMatchObject({ batchId: slotId, source: "PAID" });
  });

  it("counts one TrxID once, also when two send it at the same moment; a cancelled order frees it", async () => {
    const { slotId, admin } = await liveSetup();
    const [a, b] = await Promise.all([makeUser(), makeUser()]);
    const orders = await Promise.all([placeOrder(a.id, slotId, undefined, NOW), placeOrder(b.id, slotId, undefined, NOW)]);
    const results = await Promise.allSettled([submitPayment(a.id, pay("DDD111222"), NOW), submitPayment(b.id, pay("ddd 111222"), NOW)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "TRX_USED" } });
    const loser = results[0].status === "rejected" ? 0 : 1;
    await cancelOrder(orders[1 - loser].id, admin.id);
    await submitPayment([a, b][loser].id, pay("DDD111222"), NOW);
  });

  it("refuses nonsense and somebody without an order", async () => {
    const { slotId } = await liveSetup();
    const u = await makeUser();
    await expect(submitPayment(u.id, pay("EEE111222"), NOW)).rejects.toMatchObject({ code: "NO_ORDER" });
    await placeOrder(u.id, slotId, undefined, NOW);
    for (const bad of [{ ...pay("x") }, { ...pay("EEE111222"), from: "123" }, { ...pay("EEE111222"), method: "cash" as never }]) {
      await expect(submitPayment(u.id, bad, NOW)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
  });

  it("takes Rocket and a bank transfer, each by its own rules", async () => {
    const { slotId } = await liveSetup();
    const u = await makeUser();
    await placeOrder(u.id, slotId, undefined, NOW);
    for (const bad of [
      { method: "bkash" as const, from: "017123456789", trx: "GGG111222" },
      { method: "rocket" as const, from: "4321", trx: "GGG111222" },
      { method: "rocket" as const, from: "01712345678", trx: "GG/11-1222" },
      { method: "bank" as const, from: "123", trx: "GGG111222" },
    ]) {
      await expect(submitPayment(u.id, bad, NOW), JSON.stringify(bad)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
    await submitPayment(u.id, { method: "rocket", from: "০১৭১২৩৪৫৬৭৮৯", trx: "GGG111222" }, NOW);
    expect((await listAdmissions("check")).rows[0]).toMatchObject({ method: "rocket", from: "017123456789", trx: "GGG111222" });
    await submitPayment(u.id, { method: "bank", from: "৪৩২১", trx: "ft/27-0012" }, NOW);
    expect((await listAdmissions("check")).rows[0]).toMatchObject({ method: "bank", from: "4321", trx: "FT/27-0012" });
    expect((await listAdmissions("check", { q: "ft/27" })).total).toBe(1);
  });

  it("a payment that was not found goes back to the student with a fresh day", async () => {
    const { slotId, admin } = await liveSetup();
    const u = await makeUser();
    const order = await placeOrder(u.id, slotId, undefined, NOW);
    await submitPayment(u.id, pay("FFF111222"), NOW);
    const next = later(5 * HOLD_MS);
    await rejectPayment(order.id, admin.id, next);
    expect(await db.order.findUnique({ where: { id: order.id } })).toMatchObject({ gatewayRef: null, rejectedAt: next, heldUntil: new Date(next.getTime() + HOLD_MS) });
    await submitPayment(u.id, pay("FFF111333"), next);
    expect(await db.order.findUnique({ where: { id: order.id } })).toMatchObject({ rejectedAt: null });
  });
});

it("moves a student to another slot and takes one out, leaving account and payment", async () => {
  const { slotId, courseId, admin } = await liveSetup();
  const other = await createSlot(courseId, slotInput({ seats: 1 }), admin.id, NOW);
  const u = await makeUser();
  const order = await placeOrder(u.id, slotId, undefined, NOW);
  await markOrderPaid(order.id, admin.id);
  await moveLearner(u.id, other, admin.id);
  expect((await db.enrollment.findFirstOrThrow({ where: { userId: u.id } })).batchId).toBe(other);
  await removeLearner(u.id, courseId, admin.id);
  expect(await db.enrollment.count()).toBe(0);
  expect(await db.order.count({ where: { status: "PAID" } })).toBe(1);
});

it("an account opened by admission works at once and later, with mail switched on", async () => {
  const mailer = new InMemoryMailer();
  const deps = { ...defaultAuthDeps(), mailer };
  const { signedIn } = await registerUser({ name: "রহিমা", email: "r@example.com", password: "password123", admission: { phone: "01712345678", occupation: "ব্যাংকার", district: "ঢাকা" } }, deps);
  expect(signedIn).not.toBeNull();
  expect(mailer.sent).toEqual([]);
  expect(await login({ email: "r@example.com", password: "password123", ip: "1.1.1.1" }, deps)).toHaveProperty("sessionToken");
  expect(await db.user.findUnique({ where: { email: "r@example.com" } })).toMatchObject({ phone: "01712345678", occupation: "ব্যাংকার", district: "ঢাকা", emailVerifiedAt: null });
});
