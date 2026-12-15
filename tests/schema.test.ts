import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { makeCourse, makeUser, resetDb } from "./helpers/db";

describe("database schema", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("rejects a duplicate User.email", async () => {
    await makeUser({ email: "dup@example.com" });
    await expect(makeUser({ email: "dup@example.com" })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("rejects a duplicate Course.slug", async () => {
    await db.course.create({
      data: { slug: "same", title: "A", summary: "s", description: "d", priceBdt: 0 },
    });
    await expect(
      db.course.create({
        data: { slug: "same", title: "B", summary: "s", description: "d", priceBdt: 0 },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("rejects a second Enrollment for the same user and course", async () => {
    const user = await makeUser();
    const course = await makeCourse();
    await db.enrollment.create({
      data: { userId: user.id, courseId: course.id, source: "ADMIN" },
    });
    await expect(
      db.enrollment.create({
        data: { userId: user.id, courseId: course.id, source: "FREE" },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("cascades Course deletion to its modules and lessons", async () => {
    const course = await makeCourse({ lessons: 3 });
    expect(await db.module.count({ where: { courseId: course.id } })).toBe(1);
    expect(await db.lesson.count()).toBe(3);

    await db.course.delete({ where: { id: course.id } });

    expect(await db.module.count()).toBe(0);
    expect(await db.lesson.count()).toBe(0);
  });

  it("refuses to delete a Course that has orders or enrollments", async () => {
    const user = await makeUser();
    const course = await makeCourse();
    await db.order.create({
      data: { userId: user.id, courseId: course.id, amountBdt: 500, gateway: "manual" },
    });
    await expect(db.course.delete({ where: { id: course.id } })).rejects.toMatchObject({
      code: "P2003",
    });
  });
});
