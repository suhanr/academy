import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  getAdminStats,
  getCourseForEdit,
  listAdminCourses,
  listOrders,
  listStudents,
} from "@/server/admin/queries";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

beforeEach(resetDb);

const keys = (o: object) => Object.keys(o).sort();

describe("getAdminStats", () => {
  it("counts courses, published courses, STUDENT users and PENDING orders", async () => {
    expect(await getAdminStats()).toEqual({ courses: 0, publishedCourses: 0, students: 0, pendingOrders: 0 });
    const admin = await makeUser({ role: "ADMIN" });
    const s1 = await makeUser();
    await makeUser();
    const draft = await makeCourse();
    const pub = await makeCourse({ status: "PUBLISHED" });
    await db.order.createMany({
      data: [
        { userId: s1.id, courseId: draft.id, amountBdt: 1, status: "PENDING", gateway: "manual" },
        { userId: s1.id, courseId: pub.id, amountBdt: 1, status: "PAID", gateway: "manual" },
        { userId: admin.id, courseId: pub.id, amountBdt: 1, status: "CANCELLED", gateway: "manual" },
      ],
    });
    expect(await getAdminStats()).toEqual({ courses: 2, publishedCourses: 1, students: 2, pendingOrders: 1 });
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
  it("returns exactly the listed fields, newest first, optionally filtered by status", async () => {
    const student = await makeUser({ name: "Alice", email: "alice@example.com" });
    const course = await makeCourse({ title: "Python" });
    const base = { userId: student.id, courseId: course.id, amountBdt: 500, gateway: "manual" };
    const o1 = await db.order.create({ data: { ...base, status: "CANCELLED", createdAt: new Date("2026-01-01") } });
    const o2 = await db.order.create({ data: { ...base, status: "PAID", createdAt: new Date("2026-01-03") } });
    const o3 = await db.order.create({ data: { ...base, status: "PENDING", createdAt: new Date("2026-01-02") } });

    const all = await listOrders();
    expect(all.map((o) => o.id)).toEqual([o2.id, o3.id, o1.id]);
    expect(keys(all[0])).toEqual(
      ["amountBdt", "courseTitle", "createdAt", "gateway", "id", "status", "userEmail", "userName"].sort(),
    );
    expect(all[0]).toMatchObject({
      amountBdt: 500,
      status: "PAID",
      gateway: "manual",
      userEmail: "alice@example.com",
      userName: "Alice",
      courseTitle: "Python",
    });
    expect((await listOrders("PENDING")).map((o) => o.id)).toEqual([o3.id]);
    expect((await listOrders("CANCELLED")).map((o) => o.id)).toEqual([o1.id]);
  });

  it("caps the result at 200 rows", async () => {
    const student = await makeUser();
    const course = await makeCourse();
    await db.order.createMany({
      data: Array.from({ length: 205 }, () => ({
        userId: student.id,
        courseId: course.id,
        amountBdt: 1,
        gateway: "manual",
        status: "CANCELLED" as const,
      })),
    });
    expect(await listOrders()).toHaveLength(200);
  });
});

describe("listStudents", () => {
  it("lists only STUDENT users, newest first, with verified flag and enrollment count and no secrets", async () => {
    await makeUser({ role: "ADMIN", email: "admin@example.com" });
    const a = await makeUser({ email: "a@example.com", name: "A" });
    await db.user.update({ where: { id: a.id }, data: { createdAt: new Date("2026-01-01") } });
    const b = await makeUser({ email: "b@example.com", name: "B", verified: false });
    await db.user.update({ where: { id: b.id }, data: { createdAt: new Date("2026-01-02") } });
    const course = await makeCourse();
    await db.enrollment.create({ data: { userId: a.id, courseId: course.id, source: "ADMIN" } });

    const rows = await listStudents();
    expect(rows.map((r) => r.email)).toEqual(["b@example.com", "a@example.com"]);
    expect(keys(rows[0])).toEqual(["createdAt", "email", "enrollmentCount", "id", "name", "verified"]);
    expect(rows[0]).toMatchObject({ verified: false, enrollmentCount: 0 });
    expect(rows[1]).toMatchObject({ verified: true, enrollmentCount: 1 });
    expect(JSON.stringify(rows)).not.toMatch(/passwordHash|tokenHash|\$2[aby]\$/);
  });

  it("caps the result at 500 rows", async () => {
    const hash = (await makeUser()).passwordHash;
    await db.user.createMany({
      data: Array.from({ length: 505 }, (_, i) => ({
        email: `bulk${i}@example.com`,
        name: `Bulk ${i}`,
        passwordHash: hash,
      })),
    });
    expect(await listStudents()).toHaveLength(500);
  });
});
