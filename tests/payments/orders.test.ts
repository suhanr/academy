import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { OrderError } from "@/server/payments/errors";
import { ManualGateway, getGateway } from "@/server/payments/gateway";
import { cancelOrder, createOrder, getPendingOrder, markOrderPaid } from "@/server/payments/orders";
import { updateCourse } from "@/server/courses/service";
import { enrollManually } from "@/server/enrollment/service";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let admin: { id: string };
let student: { id: string; email: string };

beforeEach(async () => {
  await resetDb();
  admin = await makeUser({ role: "ADMIN" });
  student = await makeUser();
});

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ name: "OrderError", code });
}

describe("gateway", () => {
  it("ManualGateway always answers manual and is the only registered gateway", async () => {
    expect(ManualGateway.name).toBe("manual");
    await expect(ManualGateway.initiate({ id: "o1", amountBdt: 100 })).resolves.toEqual({ kind: "manual" });
    expect(getGateway("manual")).toBe(ManualGateway);
    expect(() => getGateway("nope")).toThrow(/nope/);
  });
});

describe("createOrder", () => {
  it("creates a PENDING manual order for a paid course, without enrolling", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 1500 });
    const order = await createOrder(student.id, course.id);
    expect(order).toMatchObject({
      userId: student.id,
      courseId: course.id,
      amountBdt: 1500,
      status: "PENDING",
      gateway: "manual",
      paidAt: null,
    });
    expect(await db.enrollment.count()).toBe(0);
    expect((await getPendingOrder(student.id, course.id))?.id).toBe(order.id);
  });

  it("returns the same order when called twice", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const a = await createOrder(student.id, course.id);
    const b = await createOrder(student.id, course.id);
    expect(b.id).toBe(a.id);
    expect(await db.order.count()).toBe(1);
  });

  it("5 concurrent calls create exactly one PENDING order and all resolve to it", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const results = await Promise.all(Array.from({ length: 5 }, () => createOrder(student.id, course.id)));
    expect(new Set(results.map((o) => o.id)).size).toBe(1);
    expect(await db.order.count()).toBe(1);
  });

  it("enrolls immediately and records a PAID free order for a free course", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    const order = await createOrder(student.id, course.id);
    expect(order).toMatchObject({ status: "PAID", gateway: "free", amountBdt: 0 });
    expect(order.paidAt).toBeInstanceOf(Date);
    const enrollment = await db.enrollment.findUniqueOrThrow({
      where: { userId_courseId: { userId: student.id, courseId: course.id } },
    });
    expect(enrollment).toMatchObject({ source: "FREE", orderId: order.id });
    expect(await getPendingOrder(student.id, course.id)).toBeNull();
  });

  it("cancels a stale PENDING order when the course became free before checkout", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 800 });
    const stale = await createOrder(student.id, course.id);
    await updateCourse(course.id, { priceBdt: 0 }, admin.id);
    const free = await createOrder(student.id, course.id);
    expect(free.id).not.toBe(stale.id);
    expect(free.status).toBe("PAID");
    expect((await db.order.findUniqueOrThrow({ where: { id: stale.id } })).status).toBe("CANCELLED");
    expect(await db.enrollment.count()).toBe(1);
  });

  it("concurrent calls on a free course create one enrollment and one order", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    const results = await Promise.allSettled(Array.from({ length: 4 }, () => createOrder(student.id, course.id)));
    expect(await db.enrollment.count()).toBe(1);
    expect(await db.order.count()).toBe(1);
    // The first wins; the rest see the enrollment.
    const rejected = results.filter((r) => r.status === "rejected");
    for (const r of rejected) expect((r as PromiseRejectedResult).reason).toMatchObject({ code: "ALREADY_ENROLLED" });
  });

  it("rejects an already enrolled user", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    await enrollManually(student.email, course.id, admin.id);
    await expectCode(createOrder(student.id, course.id), "ALREADY_ENROLLED");
    expect(await db.order.count()).toBe(0);
  });

  it("rejects DRAFT and unknown courses with COURSE_UNAVAILABLE", async () => {
    const draft = await makeCourse({ status: "DRAFT" });
    await expectCode(createOrder(student.id, draft.id), "COURSE_UNAVAILABLE");
    await expectCode(createOrder(student.id, "does-not-exist"), "COURSE_UNAVAILABLE");
    expect(await db.order.count()).toBe(0);
  });

  it("rejects an unknown user with NOT_FOUND", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    await expectCode(createOrder("ghost", course.id), "NOT_FOUND");
  });

  it("keeps the price snapshot after the course price changes", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 1000 });
    const order = await createOrder(student.id, course.id);
    await updateCourse(course.id, { priceBdt: 4000 }, admin.id);
    const again = await createOrder(student.id, course.id);
    expect(again.id).toBe(order.id);
    expect(again.amountBdt).toBe(1000);
    const paid = await markOrderPaid(order.id, admin.id);
    expect(paid.amountBdt).toBe(1000);
  });

  it("allows a new order after the previous one was cancelled", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const first = await createOrder(student.id, course.id);
    await cancelOrder(first.id, admin.id);
    const second = await createOrder(student.id, course.id);
    expect(second.id).not.toBe(first.id);
    expect(second.status).toBe("PENDING");
  });
});

describe("markOrderPaid", () => {
  it("marks paid, stores gatewayRef, enrolls with source PAID and audits once", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    const paid = await markOrderPaid(order.id, admin.id, "TXN-1");
    expect(paid).toMatchObject({ status: "PAID", gatewayRef: "TXN-1" });
    expect(paid.paidAt).toBeInstanceOf(Date);
    const enrollment = await db.enrollment.findUniqueOrThrow({
      where: { userId_courseId: { userId: student.id, courseId: course.id } },
    });
    expect(enrollment).toMatchObject({ source: "PAID", orderId: order.id });
    const audits = await db.auditLog.findMany({ where: { action: "order.paid" } });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorId: admin.id, entityType: "Order", entityId: order.id });
  });

  it("is idempotent when called twice in sequence", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    const first = await markOrderPaid(order.id, admin.id, "A");
    const second = await markOrderPaid(order.id, admin.id, "B");
    expect(second.status).toBe("PAID");
    expect(second.gatewayRef).toBe("A");
    expect(second.paidAt).toEqual(first.paidAt);
    expect(await db.enrollment.count()).toBe(1);
    expect(await db.auditLog.count({ where: { action: "order.paid" } })).toBe(1);
  });

  it("creates exactly one enrollment and one audit row under Promise.all", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    const [a, b] = await Promise.all([markOrderPaid(order.id, admin.id), markOrderPaid(order.id, admin.id)]);
    expect(a.status).toBe("PAID");
    expect(b.status).toBe("PAID");
    expect(await db.enrollment.count()).toBe(1);
    expect(await db.auditLog.count({ where: { action: "order.paid" } })).toBe(1);
  });

  it("works with a null actor (gateway callback) and writes no audit row", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    const paid = await markOrderPaid(order.id, null, "CB-1");
    expect(paid.status).toBe("PAID");
    expect(await db.enrollment.count()).toBe(1);
    expect(await db.auditLog.count({ where: { action: "order.paid" } })).toBe(0);
  });

  it("throws ORDER_CANCELLED for a cancelled order and enrolls nobody", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    await cancelOrder(order.id, admin.id);
    await expectCode(markOrderPaid(order.id, admin.id), "ORDER_CANCELLED");
    expect(await db.enrollment.count()).toBe(0);
  });

  it("throws NOT_FOUND for an unknown order", async () => {
    await expectCode(markOrderPaid("missing", admin.id), "NOT_FOUND");
  });

  it("keeps an existing manual enrollment, links the order and still marks paid", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    await enrollManually(student.email, course.id, admin.id);
    const paid = await markOrderPaid(order.id, admin.id);
    expect(paid.status).toBe("PAID");
    const enrollments = await db.enrollment.findMany();
    expect(enrollments).toHaveLength(1);
    expect(enrollments[0]).toMatchObject({ source: "ADMIN", orderId: order.id });
  });

  it("is safe against a concurrent manual enrollment", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    await Promise.all([
      markOrderPaid(order.id, admin.id),
      enrollManually(student.email, course.id, admin.id),
    ]);
    expect(await db.enrollment.count()).toBe(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAID");
  });
});

describe("cancelOrder", () => {
  it("cancels a PENDING order and audits", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    const cancelled = await cancelOrder(order.id, admin.id);
    expect(cancelled.status).toBe("CANCELLED");
    expect(await db.auditLog.count({ where: { action: "order.cancel", entityId: order.id } })).toBe(1);
    expect(await getPendingOrder(student.id, course.id)).toBeNull();
  });

  it("is a no-op on an already cancelled order", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    await cancelOrder(order.id, admin.id);
    const again = await cancelOrder(order.id, admin.id);
    expect(again.status).toBe("CANCELLED");
    expect(await db.auditLog.count({ where: { action: "order.cancel" } })).toBe(1);
  });

  it("refuses to cancel a PAID order", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    await markOrderPaid(order.id, admin.id);
    await expectCode(cancelOrder(order.id, admin.id), "ALREADY_PAID");
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAID");
  });

  it("throws NOT_FOUND for an unknown order", async () => {
    await expectCode(cancelOrder("missing", admin.id), "NOT_FOUND");
  });
});

describe("OrderError", () => {
  it("carries a code", () => {
    const e = new OrderError("NOT_FOUND");
    expect(e.code).toBe("NOT_FOUND");
    expect(e).toBeInstanceOf(Error);
  });
});
