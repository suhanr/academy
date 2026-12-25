import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createOrder } from "@/server/payments/orders";
import { createCoupon, discountFor, listCoupons, normalizeCouponCode } from "@/server/payments/coupons";
import { dhakaDay, lastSevenDays, learningStreak, recordStudyTime } from "@/server/portal/time";
import {
  countPendingSubmissions,
  createAssignment,
  getSubmission,
  gradeSubmission,
  listAssignmentsForStudent,
  listSubmissions,
  submitAssignment,
} from "@/server/portal/assignments";
import { createNotice, listNoticesForStudent } from "@/server/portal/notices";
import { listCertificates } from "@/server/portal/overview";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let admin: { id: string };
let student: { id: string };

beforeEach(async () => {
  await resetDb();
  admin = await makeUser({ role: "ADMIN" });
  student = await makeUser();
});

const asStudent = () => ({ id: student.id, role: "STUDENT" as const });

describe("coupons", () => {
  const base = { amountOffBdt: null, courseId: null, maxUses: null, expiresAt: null };

  it("normalizes codes and computes discounts that never go below zero", () => {
    expect(normalizeCouponCode(" launch 50 ")).toBe("LAUNCH50");
    expect(discountFor({ percentOff: 50, amountOffBdt: null }, 1999)).toBe(999);
    expect(discountFor({ percentOff: null, amountOffBdt: 5000 }, 1500)).toBe(1500);
  });

  it("rejects duplicate codes and coupons with both or neither discount", async () => {
    await createCoupon({ ...base, code: "launch", percentOff: 20 }, admin.id);
    await expect(createCoupon({ ...base, code: "LAUNCH", percentOff: 10 }, admin.id)).rejects.toMatchObject({
      code: "COUPON_EXISTS",
    });
    await expect(createCoupon({ ...base, code: "BOTH", percentOff: 10, amountOffBdt: 5 }, admin.id)).rejects.toMatchObject({
      code: "COUPON_INVALID",
    });
    await expect(createCoupon({ ...base, code: "NONE", percentOff: null }, admin.id)).rejects.toMatchObject({
      code: "COUPON_INVALID",
    });
  });

  it("a partial coupon lowers the pending order price and is recorded on the order", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 2000 });
    await createCoupon({ ...base, code: "HALF", percentOff: 50 }, admin.id);
    const plain = await createOrder(student.id, course.id);
    expect(plain.amountBdt).toBe(2000);
    const order = await createOrder(student.id, course.id, "half");
    expect(order.id).toBe(plain.id);
    expect(order).toMatchObject({ amountBdt: 1000, discountBdt: 1000, status: "PENDING" });
    expect(await db.enrollment.count()).toBe(0);
    expect((await listCoupons())[0].uses).toBe(1);
  });

  it("a 100% coupon enrolls at once with a PAID coupon order", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 2000 });
    await createCoupon({ ...base, code: "FREE", percentOff: 100 }, admin.id);
    const order = await createOrder(student.id, course.id, "FREE");
    expect(order).toMatchObject({ amountBdt: 0, status: "PAID", gateway: "coupon" });
    expect(await db.enrollment.count({ where: { userId: student.id, courseId: course.id } })).toBe(1);
  });

  it("disabled, expired, wrong-course and used-up codes all fail the same way", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 1000 });
    const other = await makeCourse({ status: "PUBLISHED", priceBdt: 1000 });
    await createCoupon({ ...base, code: "OTHER", percentOff: 10, courseId: other.id }, admin.id);
    await createCoupon({ ...base, code: "OLD", percentOff: 10, expiresAt: new Date(Date.now() - 1000) }, admin.id);
    const off = await createCoupon({ ...base, code: "OFF", percentOff: 10 }, admin.id);
    await db.coupon.update({ where: { id: off }, data: { active: false } });
    await createCoupon({ ...base, code: "ONCE", percentOff: 10, maxUses: 1 }, admin.id);
    for (const code of ["NOPE", "OTHER", "OLD", "OFF"]) {
      await expect(createOrder(student.id, course.id, code), code).rejects.toMatchObject({ code: "COUPON_INVALID" });
    }
    await createOrder(student.id, course.id, "ONCE");
    const second = await makeUser();
    await expect(createOrder(second.id, course.id, "ONCE")).rejects.toMatchObject({ code: "COUPON_INVALID" });
  });
});

describe("study time and streak", () => {
  it("maps instants to Dhaka calendar days (UTC+6)", () => {
    expect(dhakaDay(new Date("2026-03-01T17:59:00Z")).toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(dhakaDay(new Date("2026-03-01T18:00:00Z")).toISOString()).toBe("2026-03-02T00:00:00.000Z");
  });

  it("counts one minute per heartbeat and ignores heartbeats that come too fast", async () => {
    const t0 = new Date();
    expect(await recordStudyTime(student.id, t0)).toBe(true);
    expect(await recordStudyTime(student.id, new Date(t0.getTime() + 10_000))).toBe(false);
    expect(await recordStudyTime(student.id, new Date(t0.getTime() + 61_000))).toBe(true);
    const week = await lastSevenDays(student.id, t0);
    expect(week).toHaveLength(7);
    expect(week[6]).toMatchObject({ seconds: 120 });
    expect(week.slice(0, 6).every((d) => d.seconds === 0)).toBe(true);
  });

  it("the streak counts back from today, or from yesterday when today is still empty", async () => {
    const now = new Date("2026-06-10T06:00:00Z");
    const today = dhakaDay(now);
    const day = (n: number) => new Date(today.getTime() - n * 86_400_000);
    await db.learningDay.createMany({
      data: [1, 2, 3, 5].map((n) => ({ userId: student.id, day: day(n), seconds: 300 })),
    });
    expect(await learningStreak(student.id, now)).toBe(3);
    await db.learningDay.create({ data: { userId: student.id, day: today, seconds: 60 } });
    expect(await learningStreak(student.id, now)).toBe(4);
  });
});

describe("assignments", () => {
  it("only enrolled students can submit; graded answers are locked", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const id = await createAssignment(course.id, { title: "Write a prompt", instructions: "", maxScore: 10, dueAt: null }, admin.id);
    await expect(submitAssignment(asStudent(), id, "my answer")).rejects.toMatchObject({ code: "NOT_FOUND" });

    await db.enrollment.create({ data: { userId: student.id, courseId: course.id, source: "ADMIN" } });
    await submitAssignment(asStudent(), id, "first");
    await submitAssignment(asStudent(), id, "second");
    expect(await countPendingSubmissions()).toBe(1);

    const sub = await db.assignmentSubmission.findFirstOrThrow();
    await expect(gradeSubmission(sub.id, 11, "", admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await gradeSubmission(sub.id, 8, " good ", admin.id);
    expect(await countPendingSubmissions()).toBe(0);
    await expect(submitAssignment(asStudent(), id, "third")).rejects.toMatchObject({ code: "ALREADY_GRADED" });

    const [mine] = await listAssignmentsForStudent(student.id);
    expect(mine.submission).toMatchObject({ body: "second", status: "GRADED", score: 8, feedback: "good" });
  });

  it("the marking queue gives the longest waiting answer first; a marked one can be opened again", async () => {
    const course = await makeCourse({ status: "PUBLISHED", title: "AI" });
    const id = await createAssignment(course.id, { title: "Prompt", instructions: "Write one", maxScore: 10, dueAt: null }, admin.id);
    const later = await makeUser();
    const send = (userId: string, day: string) => db.assignmentSubmission.create({ data: { assignmentId: id, userId, body: day, submittedAt: new Date(day) } });
    await send(later.id, "2026-02-02");
    const first = await send(student.id, "2026-02-01");
    expect((await listSubmissions("SUBMITTED")).map((s) => s.body)).toEqual(["2026-02-01", "2026-02-02"]);
    await gradeSubmission(first.id, 7, "ok", admin.id);
    expect((await listSubmissions("SUBMITTED")).map((s) => s.body)).toEqual(["2026-02-02"]);
    expect(await getSubmission(first.id)).toMatchObject({ status: "GRADED", score: 7, assignment: { title: "Prompt", instructions: "Write one", maxScore: 10, courseTitle: "AI" } });
    expect(await getSubmission("nope")).toBeNull();
  });
});

describe("notices", () => {
  it("students see site-wide notices and those of their own courses only", async () => {
    const mine = await makeCourse({ status: "PUBLISHED" });
    const other = await makeCourse({ status: "PUBLISHED" });
    await db.enrollment.create({ data: { userId: student.id, courseId: mine.id, source: "ADMIN" } });
    await createNotice({ title: "All", body: "", kind: "GENERAL", courseId: null }, admin.id);
    await createNotice({ title: "Mine", body: "", kind: "LIVE", courseId: mine.id }, admin.id);
    await createNotice({ title: "Other", body: "", kind: "UPDATE", courseId: other.id }, admin.id);
    const titles = (await listNoticesForStudent(student.id)).map((n) => n.title).sort();
    expect(titles).toEqual(["All", "Mine"]);
  });
});

describe("certificates", () => {
  it("lists every course with the lessons done, and keeps a certificate that was given before a new lesson came", async () => {
    const course = await makeCourse({ status: "PUBLISHED", title: "AI", lessons: 1 });
    await db.enrollment.create({ data: { userId: student.id, courseId: course.id, source: "ADMIN" } });
    expect(await listCertificates(student.id)).toMatchObject([{ title: "AI", completed: 0, total: 1, code: null }]);
    await db.certificate.create({ data: { userId: student.id, courseId: course.id, code: "ACD-AAAAA-BBBBB" } });
    expect(await listCertificates(student.id)).toMatchObject([{ completed: 0, total: 1, code: "ACD-AAAAA-BBBBB" }]);
  });
});
