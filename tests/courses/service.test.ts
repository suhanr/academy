import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { CourseError } from "@/server/courses/errors";
import { createCourse, deleteCourse, publishCourse, unpublishCourse } from "@/server/courses/service";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let actorId: string;

const valid = { title: "AI Basics", summary: "Short", description: "Long text", priceBdt: 1500 };

async function expectCourseError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ name: "CourseError", code });
  await p.catch((e) => expect(e).toBeInstanceOf(CourseError));
}

async function audits(where: Record<string, unknown> = {}) {
  return db.auditLog.findMany({ where, orderBy: { createdAt: "asc" } });
}

beforeEach(async () => {
  await resetDb();
  actorId = (await makeUser({ role: "ADMIN" })).id;
});

describe("recordAudit", () => {
  it("stores the entry, with null actor and no meta allowed", async () => {
    await recordAudit({ actorId: null, action: "x.y", entityType: "Thing", entityId: "t1" });
    await recordAudit({
      actorId,
      action: "x.z",
      entityType: "Thing",
      entityId: "t2",
      meta: { a: 1 },
    });
    const rows = await audits();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ actorId: null, action: "x.y", entityId: "t1", meta: null });
    expect(rows[1]).toMatchObject({ actorId, action: "x.z", meta: { a: 1 } });
  });
});

describe("createCourse", () => {
  it("creates a DRAFT course with a slug from the title and one audit entry", async () => {
    const c = await createCourse(valid, actorId);
    expect(c).toMatchObject({ slug: "ai-basics", status: "DRAFT", priceBdt: 1500, thumbnailUrl: null });
    const rows = await audits();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: "course.create",
      actorId,
      entityType: "Course",
      entityId: c.id,
    });
  });

  it("appends -2, -3 for taken slugs", async () => {
    const a = await createCourse(valid, actorId);
    const b = await createCourse(valid, actorId);
    const c = await createCourse(valid, actorId);
    expect([a.slug, b.slug, c.slug]).toEqual(["ai-basics", "ai-basics-2", "ai-basics-3"]);
  });

  it("keeps a Bangla title as the slug", async () => {
    const c = await createCourse({ ...valid, title: "এআই কোর্স" }, actorId);
    expect(c.slug).toBe("এআই-কোর্স");
  });

  it("falls back to course-<random> for emoji-only titles, unique each time", async () => {
    const a = await createCourse({ ...valid, title: "🚀" }, actorId);
    const b = await createCourse({ ...valid, title: "🚀" }, actorId);
    expect(a.slug).toMatch(/^course-[a-z0-9]{6}$/);
    expect(b.slug).toMatch(/^course-[a-z0-9]{6}$/);
    expect(a.slug).not.toBe(b.slug);
  });

  it("gives simultaneous same-title creations different slugs", async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () => createCourse(valid, actorId)),
    );
    const slugs = results.map((c) => c.slug).sort();
    expect(slugs).toEqual(["ai-basics", "ai-basics-2", "ai-basics-3", "ai-basics-4"]);
    expect(await db.auditLog.count({ where: { action: "course.create" } })).toBe(4);
  });

  it("trims the title", async () => {
    const c = await createCourse({ ...valid, title: "  Padded  " }, actorId);
    expect(c.title).toBe("Padded");
  });

  it.each([
    ["negative price", { priceBdt: -1 }],
    ["fractional price", { priceBdt: 10.5 }],
    ["NaN price", { priceBdt: Number.NaN }],
    ["too large price", { priceBdt: 10_000_001 }],
    ["string price", { priceBdt: "100" as unknown as number }],
    ["empty title", { title: "" }],
    ["blank title", { title: "   " }],
    ["long title", { title: "x".repeat(201) }],
    ["long summary", { summary: "x".repeat(501) }],
    ["long description", { description: "x".repeat(20_001) }],
  ])("rejects %s with INVALID_INPUT and writes nothing", async (_name, over) => {
    await expectCourseError(createCourse({ ...valid, ...over }, actorId), "INVALID_INPUT");
    expect(await db.course.count()).toBe(0);
    expect(await db.auditLog.count()).toBe(0);
  });

  it("accepts price 0 and the upper bound", async () => {
    await createCourse({ ...valid, priceBdt: 0 }, actorId);
    await createCourse({ ...valid, priceBdt: 10_000_000 }, actorId);
    expect(await db.course.count()).toBe(2);
  });
});

describe("publishCourse / unpublishCourse", () => {
  /** A course with one module per list; every name becomes a lesson with some text. */
  async function courseWith(...modules: string[][]) {
    const c = await createCourse(valid, actorId);
    for (const [position, names] of modules.entries()) {
      await db.module.create({
        data: { courseId: c.id, title: `M${position}`, position, lessons: { create: names.map((title, i) => ({ title, position: i, body: "Text" })) } },
      });
    }
    return c;
  }

  it("refuses a course without lessons (even with an empty module)", async () => {
    const c = await courseWith([]);
    await expectCourseError(publishCourse(c.id, actorId), "NO_LESSONS");
    expect(await db.auditLog.count({ where: { action: "course.publish" } })).toBe(0);
    expect((await db.course.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("DRAFT");
  });

  it("publishes, then unpublishes, one audit each", async () => {
    const c = await courseWith([], ["L1"]);
    expect((await publishCourse(c.id, actorId)).status).toBe("PUBLISHED");
    expect((await unpublishCourse(c.id, actorId)).status).toBe("DRAFT");
    for (const action of ["course.publish", "course.unpublish"]) {
      const rows = await audits({ action });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ actorId, entityId: c.id });
    }
  });

  it("refuses while a lesson has no name or nothing in it", async () => {
    await expectCourseError(publishCourse((await courseWith(["L1", " "])).id, actorId), "NOT_READY");
    const c = await courseWith(["L1", "L2"]);
    const l2 = await db.lesson.findFirstOrThrow({ where: { title: "L2" }, orderBy: { createdAt: "desc" } });
    await db.lesson.update({ where: { id: l2.id }, data: { body: " \n ", blocks: ["TEXT"] } });
    await expectCourseError(publishCourse(c.id, actorId), "NOT_READY");
    const video = await db.video.create({ data: { lessonId: l2.id, originalName: "v", sizeBytes: 1, keyHex: "00", status: "PROCESSING" } });
    await expectCourseError(publishCourse(c.id, actorId), "NOT_READY");
    await db.video.update({ where: { id: video.id }, data: { status: "READY" } });
    expect((await publishCourse(c.id, actorId)).status).toBe("PUBLISHED");
  });

  it("throws NOT_FOUND for an unknown id", async () => {
    await expectCourseError(publishCourse("nope", actorId), "NOT_FOUND");
    await expectCourseError(unpublishCourse("nope", actorId), "NOT_FOUND");
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("deleteCourse", () => {
  it("removes a course with modules and lessons (cascade) and audits once", async () => {
    const c = await makeCourse({ lessons: 3 });
    await deleteCourse(c.id, actorId);
    expect(await db.course.count()).toBe(0);
    expect(await db.module.count()).toBe(0);
    expect(await db.lesson.count()).toBe(0);
    const a = await audits();
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ action: "course.delete", actorId, entityType: "Course", entityId: c.id });
  });

  it("refuses when an enrollment exists", async () => {
    const c = await makeCourse();
    const student = await makeUser();
    await db.enrollment.create({ data: { userId: student.id, courseId: c.id, source: "ADMIN" } });
    await expectCourseError(deleteCourse(c.id, actorId), "HAS_ENROLLMENTS");
    expect(await db.course.count()).toBe(1);
    expect(await db.auditLog.count()).toBe(0);
  });

  it("refuses when only an order exists (FK is Restrict)", async () => {
    const c = await makeCourse();
    const student = await makeUser();
    await db.order.create({
      data: { userId: student.id, courseId: c.id, amountBdt: 1000, gateway: "manual" },
    });
    await expectCourseError(deleteCourse(c.id, actorId), "HAS_ENROLLMENTS");
    expect(await db.course.count()).toBe(1);
  });

  it("throws NOT_FOUND for an unknown id", async () => {
    await expectCourseError(deleteCourse("nope", actorId), "NOT_FOUND");
    expect(await db.auditLog.count()).toBe(0);
  });
});
