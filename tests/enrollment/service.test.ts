import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { enrollManually, isEnrolled, listEnrollments } from "@/server/enrollment/service";
import { createOrder } from "@/server/payments/orders";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let admin: { id: string };
let student: { id: string; email: string };

beforeEach(async () => {
  await resetDb();
  admin = await makeUser({ role: "ADMIN" });
  student = await makeUser({ email: "alice@example.com" });
});

describe("enrollManually", () => {
  it("normalizes the email, creates an ADMIN enrollment and audits", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const enrollment = await enrollManually("  Alice@Example.COM ", course.id, admin.id);
    expect(enrollment).toMatchObject({ userId: student.id, courseId: course.id, source: "ADMIN", orderId: null });
    expect(await isEnrolled(student.id, course.id)).toBe(true);
    const audits = await db.auditLog.findMany({ where: { action: "enrollment.manual" } });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorId: admin.id, entityType: "Enrollment", entityId: enrollment.id });
  });

  it("is idempotent: returns the existing enrollment with no second audit row", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const a = await enrollManually(student.email, course.id, admin.id);
    const b = await enrollManually(student.email, course.id, admin.id);
    expect(b.id).toBe(a.id);
    expect(await db.enrollment.count()).toBe(1);
    expect(await db.auditLog.count({ where: { action: "enrollment.manual" } })).toBe(1);
  });

  it("is idempotent under concurrent calls", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const results = await Promise.all([
      enrollManually(student.email, course.id, admin.id),
      enrollManually(student.email, course.id, admin.id),
      enrollManually(student.email, course.id, admin.id),
    ]);
    expect(new Set(results.map((e) => e.id)).size).toBe(1);
    expect(await db.enrollment.count()).toBe(1);
    expect(await db.auditLog.count({ where: { action: "enrollment.manual" } })).toBe(1);
  });

  it("rejects unknown users and unknown courses with NOT_FOUND", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    await expect(enrollManually("nobody@example.com", course.id, admin.id)).rejects.toMatchObject({
      name: "OrderError",
      code: "NOT_FOUND",
    });
    await expect(enrollManually(student.email, "missing", admin.id)).rejects.toMatchObject({
      name: "OrderError",
      code: "NOT_FOUND",
    });
    expect(await db.enrollment.count()).toBe(0);
  });

  it("works for DRAFT courses", async () => {
    const draft = await makeCourse({ status: "DRAFT" });
    const e = await enrollManually(student.email, draft.id, admin.id);
    expect(e.courseId).toBe(draft.id);
  });

  it("leaves a PENDING order for the course untouched", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const order = await createOrder(student.id, course.id);
    await enrollManually(student.email, course.id, admin.id);
    const after = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.status).toBe("PENDING");
  });
});

describe("isEnrolled", () => {
  it("is false without an enrollment and per user/course", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const other = await makeUser();
    expect(await isEnrolled(student.id, course.id)).toBe(false);
    await enrollManually(student.email, course.id, admin.id);
    expect(await isEnrolled(student.id, course.id)).toBe(true);
    expect(await isEnrolled(other.id, course.id)).toBe(false);
  });
});

describe("listEnrollments", () => {
  it("returns only that user's courses as cards, newest enrollment first", async () => {
    const first = await makeCourse({ status: "PUBLISHED", lessons: 3, priceBdt: 700 });
    const second = await makeCourse({ status: "PUBLISHED", lessons: 1 });
    const notMine = await makeCourse({ status: "PUBLISHED" });
    const other = await makeUser();
    await enrollManually(student.email, first.id, admin.id);
    await enrollManually(student.email, second.id, admin.id);
    await enrollManually(other.email, notMine.id, admin.id);

    const list = await listEnrollments(student.id);
    expect(list.map((e) => e.course.id)).toEqual([second.id, first.id]);
    expect(list[1]!.course).toEqual({
      id: first.id,
      slug: first.slug,
      title: first.title,
      summary: first.summary,
      priceBdt: 700,
      thumbnailUrl: null,
      lessonCount: 3,
      category: "",
      level: "BEGINNER",
      instructorName: "",
      coverTheme: 0,
      isDemo: false,
      totalDurationSec: 0,
    });
    expect(list[0]!.enrolledAt).toBeInstanceOf(Date);
    expect(list[0]!.enrolledAt.getTime()).toBeGreaterThanOrEqual(list[1]!.enrolledAt.getTime());
    expect(await listEnrollments(other.id)).toHaveLength(1);
  });

  it("still lists a course that has since become DRAFT", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    await enrollManually(student.email, course.id, admin.id);
    await db.course.update({ where: { id: course.id }, data: { status: "DRAFT" } });
    expect((await listEnrollments(student.id)).map((e) => e.course.id)).toEqual([course.id]);
  });

  it("is empty for a user with no enrollments", async () => {
    expect(await listEnrollments(student.id)).toEqual([]);
  });
});

describe("Enrollment -> Course foreign key", () => {
  it("blocks deleting a course that has an enrollment (Restrict, P2003)", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    await enrollManually(student.email, course.id, admin.id);
    await expect(db.course.delete({ where: { id: course.id } })).rejects.toMatchObject({ code: "P2003" });
    expect(await db.course.count({ where: { id: course.id } })).toBe(1);
  });
});
