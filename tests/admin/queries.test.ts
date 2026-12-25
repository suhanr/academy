import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  getAdminTodo,
  getAdminTotals,
  getCourseForEdit,
  getStudentForAdmin,
  getWeeklyFigures,
  listAdminCourses,
  listLatestEnrollments,
  listOrders,
  listStudents,
  listTopCourses,
  PAGE_SIZE,
} from "@/server/admin/queries";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

beforeEach(resetDb);

const keys = (o: object) => Object.keys(o).sort();

describe("getAdminTodo", () => {
  it("counts only what is waiting for the trainer", async () => {
    expect(await getAdminTodo()).toEqual({ orders: 0, grading: 0, questions: 0, reports: 0, requests: 0, alerts: 0 });
    const s = await makeUser();
    const course = await makeCourse();
    const lesson = await db.lesson.findFirstOrThrow();
    const order = { userId: s.id, courseId: course.id, amountBdt: 1, gateway: "manual" };
    await db.order.createMany({ data: [{ ...order, status: "PENDING" }, { ...order, status: "PENDING" }, { ...order, status: "PAID" }] });
    const a = await db.assignment.create({ data: { courseId: course.id, title: "A" } });
    await db.assignmentSubmission.create({ data: { assignmentId: a.id, userId: s.id, body: "x" } });
    await db.lessonQuestion.createMany({ data: [{ userId: s.id, lessonId: lesson.id, body: "?" }, { userId: s.id, lessonId: lesson.id, body: "?", answer: "!", answeredAt: new Date() }] });
    await db.lessonReport.create({ data: { userId: s.id, lessonId: lesson.id, message: "m" } });
    await db.courseRequest.createMany({ data: [{ userId: s.id, title: "t" }, { userId: s.id, title: "t", status: "DONE" }] });
    await db.securityEvent.createMany({ data: [{ kind: "FAST_DOWNLOAD" }, { kind: "ADMIN_LOGIN" }] });
    expect(await getAdminTodo()).toEqual({ orders: 2, grading: 1, questions: 1, reports: 1, requests: 1, alerts: 1 });
  });
});

describe("figures for the admin home", () => {
  it("puts income and new students into weeks that start on Saturday in Dhaka", async () => {
    const now = new Date("2026-12-23T06:00:00Z"); // Wednesday; its week began on Saturday 19 December
    const joined = async (iso: string, role: "STUDENT" | "ADMIN" = "STUDENT") => {
      const u = await makeUser({ role });
      return db.user.update({ where: { id: u.id }, data: { createdAt: new Date(iso) } });
    };
    // 18:30 UTC on Friday is already Saturday in Dhaka; 17:30 UTC is still Friday.
    const s = await joined("2026-12-18T18:30:00Z");
    await joined("2026-12-18T17:30:00Z");
    await joined("2026-12-22T00:00:00Z", "ADMIN");
    await joined("2026-01-01T00:00:00Z");
    const course = await makeCourse();
    const order = (status: "PAID" | "PENDING", amountBdt: number, paidAt: string | null) => ({ userId: s.id, courseId: course.id, amountBdt, gateway: "manual", status, paidAt: paidAt && new Date(paidAt) });
    await db.order.createMany({ data: [order("PAID", 1500, "2026-12-20T10:00:00Z"), order("PAID", 500, "2026-12-13T10:00:00Z"), order("PENDING", 900, null), order("PAID", 70, "2026-01-05T10:00:00Z")] });
    const weeks = await getWeeklyFigures(3, now);
    expect(weeks).toEqual([
      { start: new Date("2026-12-05T00:00:00Z"), revenueBdt: 0, students: 0 },
      { start: new Date("2026-12-12T00:00:00Z"), revenueBdt: 500, students: 1 },
      { start: new Date("2026-12-19T00:00:00Z"), revenueBdt: 1500, students: 1 },
    ]);
    expect(await getAdminTotals()).toEqual({ revenueBdt: 2070, students: 3, courses: 1, lessons: 2 });
  });

  it("lists the courses with the most students and the newest enrolments", async () => {
    const [a, b] = [await makeUser({ name: "A" }), await makeUser({ name: "B" })];
    const big = await makeCourse({ title: "Big" });
    const small = await makeCourse({ title: "Small" });
    await makeCourse({ title: "Nobody" });
    await db.order.create({ data: { userId: a.id, courseId: big.id, amountBdt: 1200, gateway: "manual", status: "PAID", paidAt: new Date() } });
    await db.order.create({ data: { userId: b.id, courseId: big.id, amountBdt: 999, gateway: "manual", status: "PENDING" } });
    const enroll = (userId: string, courseId: string, day: string) => db.enrollment.create({ data: { userId, courseId, source: "PAID", createdAt: new Date(day) } });
    await enroll(a.id, big.id, "2026-01-01");
    await enroll(b.id, big.id, "2026-01-03");
    await enroll(a.id, small.id, "2026-01-02");
    expect(await listTopCourses()).toEqual([
      { id: big.id, title: "Big", students: 2, revenueBdt: 1200 },
      { id: small.id, title: "Small", students: 1, revenueBdt: 0 },
    ]);
    expect((await listLatestEnrollments(2)).map((e) => [e.studentName, e.courseTitle, e.source])).toEqual([["B", "Big", "PAID"], ["A", "Small", "PAID"]]);
  });
});

describe("listAdminCourses", () => {
  it("returns exactly the listed fields with lesson and enrollment counts, newest first", async () => {
    const student = await makeUser();
    const older = await makeCourse({ title: "Older", lessons: 3 });
    await new Promise((r) => setTimeout(r, 5));
    const newer = await makeCourse({ title: "Newer", lessons: 1, status: "PUBLISHED", priceBdt: 99 });
    await db.module.create({
      data: { courseId: newer.id, title: "M2", position: 2, lessons: { create: [{ title: "x", position: 1 }] } },
    });
    await db.enrollment.create({ data: { userId: student.id, courseId: newer.id, source: "ADMIN" } });

    const rows = await listAdminCourses();
    expect(rows.map((r) => r.title)).toEqual(["Newer", "Older"]);
    expect(keys(rows[0])).toEqual(
      ["enrollmentCount", "id", "lessonCount", "priceBdt", "slug", "status", "title"].sort(),
    );
    expect(rows[0]).toMatchObject({ id: newer.id, status: "PUBLISHED", priceBdt: 99, lessonCount: 2, enrollmentCount: 1 });
    expect(rows[1]).toMatchObject({ id: older.id, status: "DRAFT", lessonCount: 3, enrollmentCount: 0 });
  });
});

describe("getCourseForEdit", () => {
  it("returns the full course with modules and lessons in position order", async () => {
    const course = await makeCourse({ lessons: 0 });
    const m2 = await db.module.create({ data: { courseId: course.id, title: "Second", position: 5 } });
    const m1 = await db.module.create({ data: { courseId: course.id, title: "First", position: 2 } });
    await db.lesson.createMany({
      data: [
        { moduleId: m1.id, title: "b", position: 2 },
        { moduleId: m1.id, title: "a", position: 1, description: "d", durationSec: 60 },
      ],
    });
    const got = await getCourseForEdit(course.id);
    expect(got).not.toBeNull();
    expect(keys(got!)).toEqual(
      [
        "category", "coverTheme", "createdAt", "description", "id", "instructorBio", "instructorImage", "instructorName", "instructorTitle", "level",
        "modules", "outcomes", "priceBdt", "requirements", "slug", "status", "summary", "thumbnailUrl", "title", "updatedAt",
      ].sort(),
    );
    const mods = got!.modules.filter((m) => m.id === m1.id || m.id === m2.id);
    expect(mods.map((m) => m.title)).toEqual(["First", "Second"]);
    expect(keys(mods[0])).toEqual(["id", "lessons", "position", "title"]);
    expect(keys(mods[0].lessons[0])).toEqual(["description", "durationSec", "hasQuiz", "hasVideo", "id", "position", "title"]);
    expect(mods[0].lessons.map((l) => l.title)).toEqual(["a", "b"]);
    expect(mods[0].lessons[0]).toMatchObject({ description: "d", durationSec: 60 });
  });

  it("returns null for an unknown or empty id", async () => {
    expect(await getCourseForEdit("nope")).toBeNull();
    expect(await getCourseForEdit("")).toBeNull();
  });
});

describe("listOrders", () => {
  it("returns exactly the listed fields, newest first, filtered by status", async () => {
    const student = await makeUser({ name: "Alice", email: "alice@example.com" });
    const course = await makeCourse({ title: "Python" });
    const coupon = await db.coupon.create({ data: { code: "HALF", percentOff: 50 } });
    const base = { userId: student.id, courseId: course.id, amountBdt: 500, gateway: "manual" };
    const o1 = await db.order.create({ data: { ...base, status: "CANCELLED", createdAt: new Date("2026-01-01") } });
    const o2 = await db.order.create({ data: { ...base, status: "PAID", createdAt: new Date("2026-01-03"), paidAt: new Date("2026-01-04"), couponId: coupon.id, discountBdt: 500 } });
    const o3 = await db.order.create({ data: { ...base, status: "PENDING", createdAt: new Date("2026-01-02") } });

    const all = await listOrders();
    expect(all.total).toBe(3);
    expect(all.rows.map((o) => o.id)).toEqual([o2.id, o3.id, o1.id]);
    expect(keys(all.rows[0])).toEqual(["amountBdt", "couponCode", "courseTitle", "createdAt", "discountBdt", "gateway", "id", "paidAt", "status", "userEmail", "userId", "userName"]);
    expect(all.rows[0]).toMatchObject({ amountBdt: 500, status: "PAID", gateway: "manual", userEmail: "alice@example.com", userName: "Alice", courseTitle: "Python", couponCode: "HALF", discountBdt: 500 });
    expect((await listOrders({ status: "PENDING" })).rows.map((o) => o.id)).toEqual([o3.id]);
  });

  it("searches the student, the course and the coupon, and takes wildcards literally", async () => {
    const alice = await makeUser({ name: "Alice", email: "alice@example.com" });
    const bob = await makeUser({ name: "Bob", email: "bob@example.com" });
    const course = await makeCourse({ title: "Python" });
    const coupon = await db.coupon.create({ data: { code: "EID50", percentOff: 50 } });
    await db.order.create({ data: { userId: alice.id, courseId: course.id, amountBdt: 1, gateway: "manual", couponId: coupon.id } });
    await db.order.create({ data: { userId: bob.id, courseId: course.id, amountBdt: 1, gateway: "manual" } });
    const found = async (q: string) => (await listOrders({ q })).total;
    expect(await Promise.all(["ali", "BOB@", "python", "eid", "%", "zzz", "  "].map(found))).toEqual([1, 1, 2, 1, 0, 0, 2]);
  });

  it("comes in pages", async () => {
    const student = await makeUser();
    const course = await makeCourse();
    await db.order.createMany({
      data: Array.from({ length: PAGE_SIZE + 5 }, () => ({ userId: student.id, courseId: course.id, amountBdt: 1, gateway: "manual", status: "CANCELLED" as const })),
    });
    const [one, two] = [await listOrders(), await listOrders({ page: 2 })];
    expect([one.rows.length, two.rows.length, two.total]).toEqual([PAGE_SIZE, 5, PAGE_SIZE + 5]);
    expect(new Set([...one.rows, ...two.rows].map((o) => o.id)).size).toBe(PAGE_SIZE + 5);
  });
});

describe("students", () => {
  it("lists only STUDENT users, newest first, with their courses, progress, last visit and no secrets", async () => {
    await makeUser({ role: "ADMIN", email: "admin@example.com" });
    const a = await makeUser({ email: "a@example.com", name: "Asha" });
    await db.user.update({ where: { id: a.id }, data: { createdAt: new Date("2026-01-01") } });
    const b = await makeUser({ email: "b@example.com", name: "Babu", verified: false });
    await db.user.update({ where: { id: b.id }, data: { createdAt: new Date("2026-01-02") } });
    const course = await makeCourse({ title: "AI", lessons: 3 });
    const lesson = await db.lesson.findFirstOrThrow({ where: { title: "Lesson 1" } });
    await db.enrollment.create({ data: { userId: a.id, courseId: course.id, source: "ADMIN" } });
    await db.lessonProgress.create({ data: { userId: a.id, lessonId: lesson.id, completedAt: new Date() } });
    await db.session.create({ data: { userId: a.id, tokenHash: "x", expiresAt: new Date(), createdAt: new Date("2026-01-05") } });

    const { rows, total } = await listStudents();
    expect(total).toBe(2);
    expect(rows.map((r) => r.email)).toEqual(["b@example.com", "a@example.com"]);
    expect(keys(rows[0])).toEqual(["courses", "createdAt", "email", "id", "lastSeenAt", "name", "verified"]);
    expect(rows[0]).toMatchObject({ verified: false, courses: [], lastSeenAt: null });
    expect(rows[1]).toMatchObject({ verified: true, courses: [{ id: course.id, title: "AI", completed: 1, total: 3 }] });
    // The lesson of a moment ago is later than the sign-in of January.
    expect(rows[1].lastSeenAt!.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(JSON.stringify(rows)).not.toMatch(/passwordHash|tokenHash|\$2[aby]\$/);

    expect((await listStudents({ q: "ash" })).rows.map((r) => r.name)).toEqual(["Asha"]);
    expect((await listStudents({ q: "B@EXAMPLE" })).total).toBe(1);
    expect((await listStudents({ q: "admin" })).total).toBe(0);
  });

  it("opens one student with courses and orders", async () => {
    const s = await makeUser({ name: "Asha" });
    const course = await makeCourse({ title: "AI", lessons: 2 });
    await db.enrollment.create({ data: { userId: s.id, courseId: course.id, source: "ADMIN" } });
    await db.order.create({ data: { userId: s.id, courseId: course.id, amountBdt: 700, gateway: "manual" } });
    const got = (await getStudentForAdmin(s.id))!;
    expect(got).toMatchObject({ name: "Asha", courses: [{ title: "AI", completed: 0, total: 2 }], orders: [{ amountBdt: 700, status: "PENDING", courseTitle: "AI" }] });
    expect(await getStudentForAdmin("nope")).toBeNull();
  });
});
