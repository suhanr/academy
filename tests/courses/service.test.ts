import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { CourseError } from "@/server/courses/errors";
import {
  addLesson,
  addModule,
  createCourse,
  deleteCourse,
  publishCourse,
  reorderLessons,
  reorderModules,
  unpublishCourse,
  updateCourse,
} from "@/server/courses/service";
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

describe("updateCourse", () => {
  it("updates only the given fields, never the slug, and audits field names only", async () => {
    const c = await createCourse(valid, actorId);
    const u = await updateCourse(c.id, { title: "Totally New", priceBdt: 0 }, actorId);
    expect(u).toMatchObject({ title: "Totally New", priceBdt: 0, slug: "ai-basics", summary: "Short" });
    const rows = await audits({ action: "course.update" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorId, entityType: "Course", entityId: c.id });
    expect(rows[0].meta).toEqual({ fields: ["title", "priceBdt"] });
  });

  it("sets and clears the thumbnail", async () => {
    const c = await createCourse(valid, actorId);
    expect((await updateCourse(c.id, { thumbnailUrl: "https://x.test/a.png" }, actorId)).thumbnailUrl).toBe(
      "https://x.test/a.png",
    );
    expect((await updateCourse(c.id, { thumbnailUrl: "/img/a.png" }, actorId)).thumbnailUrl).toBe("/img/a.png");
    expect((await updateCourse(c.id, { thumbnailUrl: null }, actorId)).thumbnailUrl).toBeNull();
  });

  it.each([
    ["javascript url", { thumbnailUrl: "javascript:alert(1)" }],
    ["data url", { thumbnailUrl: "data:text/html,x" }],
    ["protocol-relative", { thumbnailUrl: "//evil.test/a.png" }],
    ["backslash trick", { thumbnailUrl: "/\\evil.test" }],
    ["relative without slash", { thumbnailUrl: "img/a.png" }],
    ["empty string", { thumbnailUrl: "" }],
    ["negative price", { priceBdt: -5 }],
    ["fractional price", { priceBdt: 1.5 }],
    ["empty title", { title: " " }],
    ["unknown key (slug)", { slug: "hacked" }],
    ["unknown key (status)", { status: "PUBLISHED" }],
    ["empty patch", {}],
  ])("rejects %s with INVALID_INPUT and writes nothing", async (_n, patch) => {
    const c = await createCourse(valid, actorId);
    await expectCourseError(updateCourse(c.id, patch as never, actorId), "INVALID_INPUT");
    expect(await db.auditLog.count({ where: { action: "course.update" } })).toBe(0);
    const after = await db.course.findUniqueOrThrow({ where: { id: c.id } });
    expect(after.slug).toBe("ai-basics");
    expect(after.status).toBe("DRAFT");
  });

  it("ignores keys explicitly set to undefined", async () => {
    const c = await createCourse(valid, actorId);
    const u = await updateCourse(c.id, { title: "New", summary: undefined }, actorId);
    expect(u.summary).toBe("Short");
    expect((await audits({ action: "course.update" }))[0].meta).toEqual({ fields: ["title"] });
  });

  it("throws NOT_FOUND for an unknown id", async () => {
    await expectCourseError(updateCourse("nope", { title: "x" }, actorId), "NOT_FOUND");
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("publishCourse / unpublishCourse", () => {
  it("refuses a course without lessons (even with an empty module)", async () => {
    const c = await createCourse(valid, actorId);
    await expectCourseError(publishCourse(c.id, actorId), "NO_LESSONS");
    await addModule(c.id, "M1", actorId);
    await expectCourseError(publishCourse(c.id, actorId), "NO_LESSONS");
    expect(await db.auditLog.count({ where: { action: "course.publish" } })).toBe(0);
    expect((await db.course.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("DRAFT");
  });

  it("publishes after addModule + addLesson, then unpublishes, one audit each", async () => {
    const c = await createCourse(valid, actorId);
    const m = await addModule(c.id, "M1", actorId);
    await addLesson(m.id, { title: "L1" }, actorId);
    const p = await publishCourse(c.id, actorId);
    expect(p.status).toBe("PUBLISHED");
    const u = await unpublishCourse(c.id, actorId);
    expect(u.status).toBe("DRAFT");
    for (const action of ["course.publish", "course.unpublish"]) {
      const rows = await audits({ action });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ actorId, entityId: c.id });
    }
  });

  it("counts lessons across all modules", async () => {
    const c = await createCourse(valid, actorId);
    await addModule(c.id, "empty", actorId);
    const m2 = await addModule(c.id, "has lesson", actorId);
    await addLesson(m2.id, { title: "L" }, actorId);
    expect((await publishCourse(c.id, actorId)).status).toBe("PUBLISHED");
  });

  it("throws NOT_FOUND for an unknown id", async () => {
    await expectCourseError(publishCourse("nope", actorId), "NOT_FOUND");
    await expectCourseError(unpublishCourse("nope", actorId), "NOT_FOUND");
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("addModule / addLesson", () => {
  it("appends modules and lessons at the end with audit entries", async () => {
    const c = await createCourse(valid, actorId);
    const m1 = await addModule(c.id, "  First ", actorId);
    const m2 = await addModule(c.id, "Second", actorId);
    expect(m1.title).toBe("First");
    expect(m2.position).toBeGreaterThan(m1.position);
    const l1 = await addLesson(m1.id, { title: "A", description: "d", durationSec: 90 }, actorId);
    const l2 = await addLesson(m1.id, { title: "B" }, actorId);
    expect(l1).toMatchObject({ description: "d", durationSec: 90, moduleId: m1.id });
    expect(l2.position).toBeGreaterThan(l1.position);
    const mods = await audits({ action: "module.add" });
    const lessons = await audits({ action: "lesson.add" });
    expect(mods).toHaveLength(2);
    expect(lessons).toHaveLength(2);
    expect(mods[0]).toMatchObject({ actorId, entityType: "Module", entityId: m1.id });
    expect(mods[0].meta).toEqual({ courseId: c.id });
    expect(lessons[0]).toMatchObject({ actorId, entityType: "Lesson", entityId: l1.id });
    expect(lessons[0].meta).toEqual({ moduleId: m1.id, courseId: c.id });
  });

  it("appends after existing seeded content (makeCourse positions start at 1)", async () => {
    const seeded = await makeCourse({ lessons: 2 });
    const mod = await db.module.findFirstOrThrow({ where: { courseId: seeded.id } });
    const m = await addModule(seeded.id, "New", actorId);
    expect(m.position).toBe(mod.position + 1);
    const l = await addLesson(mod.id, { title: "New" }, actorId);
    expect(l.position).toBe(3);
  });

  it("gives concurrent adds distinct, consecutive positions", async () => {
    const c = await createCourse(valid, actorId);
    const mods = await Promise.all(
      Array.from({ length: 5 }, (_, i) => addModule(c.id, `M${i}`, actorId)),
    );
    expect(mods.map((m) => m.position).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
    const lessons = await Promise.all(
      Array.from({ length: 5 }, (_, i) => addLesson(mods[0].id, { title: `L${i}` }, actorId)),
    );
    expect(lessons.map((l) => l.position).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
  });

  it.each([
    ["empty module title", ""],
    ["long module title", "x".repeat(201)],
  ])("rejects %s", async (_n, moduleTitle) => {
    const c = await createCourse(valid, actorId);
    await expectCourseError(addModule(c.id, moduleTitle, actorId), "INVALID_INPUT");
    expect(await db.auditLog.count({ where: { action: "module.add" } })).toBe(0);
  });

  it.each([
    ["empty title", { title: "" }],
    ["negative duration", { title: "x", durationSec: -1 }],
    ["fractional duration", { title: "x", durationSec: 1.5 }],
    ["long description", { title: "x", description: "x".repeat(20_001) }],
  ])("rejects lesson with %s", async (_n, input) => {
    const c = await createCourse(valid, actorId);
    const m = await addModule(c.id, "M", actorId);
    await expectCourseError(addLesson(m.id, input, actorId), "INVALID_INPUT");
    expect(await db.lesson.count()).toBe(0);
    expect(await db.auditLog.count({ where: { action: "lesson.add" } })).toBe(0);
  });

  it("throws NOT_FOUND for unknown parents", async () => {
    await expectCourseError(addModule("nope", "M", actorId), "NOT_FOUND");
    await expectCourseError(addLesson("nope", { title: "L" }, actorId), "NOT_FOUND");
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("reorderModules / reorderLessons", () => {
  async function setup() {
    const c = await createCourse(valid, actorId);
    const m = await Promise.all([addModule(c.id, "A", actorId), addModule(c.id, "B", actorId)]);
    const mods = await db.module.findMany({ where: { courseId: c.id }, orderBy: { position: "asc" } });
    const lessons = [];
    for (const t of ["L1", "L2", "L3"]) lessons.push(await addLesson(mods[0].id, { title: t }, actorId));
    return { c, mods, m, lessons };
  }

  it("persists the new lesson order as positions 0..n-1 with one audit entry", async () => {
    const { mods, lessons } = await setup();
    const ids = [lessons[2].id, lessons[0].id, lessons[1].id];
    await reorderLessons(mods[0].id, ids, actorId);
    const rows = await db.lesson.findMany({ where: { moduleId: mods[0].id }, orderBy: { position: "asc" } });
    expect(rows.map((r) => r.id)).toEqual(ids);
    expect(rows.map((r) => r.position)).toEqual([0, 1, 2]);
    const a = await audits({ action: "lesson.reorder" });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ actorId, entityType: "Module", entityId: mods[0].id });
    expect(a[0].meta).toEqual({ orderedIds: ids });
  });

  it("persists the new module order", async () => {
    const { c, mods } = await setup();
    const ids = [mods[1].id, mods[0].id];
    await reorderModules(c.id, ids, actorId);
    const rows = await db.module.findMany({ where: { courseId: c.id }, orderBy: { position: "asc" } });
    expect(rows.map((r) => r.id)).toEqual(ids);
    expect(rows.map((r) => r.position)).toEqual([0, 1]);
    const a = await audits({ action: "module.reorder" });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ actorId, entityType: "Course", entityId: c.id });
  });

  it.each([
    ["missing id", (ids: string[]) => ids.slice(1)],
    ["extra id", (ids: string[]) => [...ids, "ghost"]],
    ["duplicate id", (ids: string[]) => [ids[0], ids[0], ids[1]]],
    ["wrong id", (ids: string[]) => [ids[0], ids[1], "ghost"]],
    ["empty list", () => []],
  ])("rejects lesson order with %s and changes nothing", async (_n, mutate) => {
    const { mods, lessons } = await setup();
    const before = lessons.map((l) => l.id);
    await expectCourseError(reorderLessons(mods[0].id, mutate(before), actorId), "INVALID_ORDER");
    const rows = await db.lesson.findMany({ where: { moduleId: mods[0].id }, orderBy: { position: "asc" } });
    expect(rows.map((r) => r.id)).toEqual(before);
    expect(await db.auditLog.count({ where: { action: "lesson.reorder" } })).toBe(0);
  });

  it("rejects module order with ids from another course", async () => {
    const { c, mods } = await setup();
    const other = await makeCourse();
    const foreign = await db.module.findFirstOrThrow({ where: { courseId: other.id } });
    await expectCourseError(reorderModules(c.id, [mods[0].id, foreign.id], actorId), "INVALID_ORDER");
    await expectCourseError(reorderModules(c.id, "nope" as unknown as string[], actorId), "INVALID_ORDER");
    expect(await db.auditLog.count({ where: { action: "module.reorder" } })).toBe(0);
  });

  it("throws NOT_FOUND for unknown parents", async () => {
    await expectCourseError(reorderModules("nope", [], actorId), "NOT_FOUND");
    await expectCourseError(reorderLessons("nope", [], actorId), "NOT_FOUND");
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
