import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getPublishedCourseBySlug, listPublishedCourses } from "@/server/courses/catalog";
import { createCourse, publishCourse, unpublishCourse } from "@/server/courses/service";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let actorId: string;

beforeEach(async () => {
  await resetDb();
  actorId = (await makeUser({ role: "ADMIN" })).id;
});

/** Creates and publishes a course through the authoring service with one lesson. */
async function publishedViaService(title: string) {
  const course = await createCourse({ title, summary: "S", description: "D", priceBdt: 500 }, actorId);
  await db.module.create({ data: { courseId: course.id, title: "Module", position: 0, lessons: { create: { title: "Lesson", position: 0, body: "Text" } } } });
  await publishCourse(course.id, actorId);
  return course;
}

describe("listPublishedCourses", () => {
  it("excludes DRAFT courses and returns exactly the card fields", async () => {
    const draft = await makeCourse({ status: "DRAFT" });
    const published = await makeCourse({ status: "PUBLISHED", lessons: 3, priceBdt: 2500 });

    const list = await listPublishedCourses();
    expect(list.map((c) => c.id)).toEqual([published.id]);
    expect(list.map((c) => c.id)).not.toContain(draft.id);
    expect(list[0]).toEqual({
      id: published.id,
      slug: published.slug,
      title: published.title,
      summary: "Summary",
      priceBdt: 2500,
      thumbnailUrl: null,
      lessonCount: 3,
      category: "",
      level: "BEGINNER",
      instructorName: "",
      coverTheme: 0,
      isDemo: false,
      totalDurationSec: 0,
    });
  });

  it("computes lessonCount per course across all modules", async () => {
    const a = await makeCourse({ status: "PUBLISHED", lessons: 2 });
    const b = await makeCourse({ status: "PUBLISHED", lessons: 5 });
    // a second module on `a` with 3 more lessons
    await db.module.create({
      data: {
        courseId: a.id,
        title: "Module 2",
        position: 2,
        lessons: { create: [1, 2, 3].map((n) => ({ title: `L${n}`, position: n })) },
      },
    });

    const counts = Object.fromEntries((await listPublishedCourses()).map((c) => [c.id, c.lessonCount]));
    expect(counts).toEqual({ [a.id]: 5, [b.id]: 5 });
  });

  it("reports lessonCount 0 for a published course whose lessons were removed", async () => {
    const c = await makeCourse({ status: "PUBLISHED", lessons: 1 });
    await db.lesson.deleteMany({ where: { module: { courseId: c.id } } });
    const list = await listPublishedCourses();
    expect(list).toHaveLength(1);
    expect(list[0].lessonCount).toBe(0);
  });

  it("orders newest first, breaking createdAt ties by id", async () => {
    const old = await makeCourse({ status: "PUBLISHED" });
    const mid = await makeCourse({ status: "PUBLISHED" });
    const fresh = await makeCourse({ status: "PUBLISHED" });
    await db.course.update({ where: { id: old.id }, data: { createdAt: new Date("2026-01-01T00:00:00Z") } });
    await db.course.update({ where: { id: mid.id }, data: { createdAt: new Date("2026-02-01T00:00:00Z") } });
    await db.course.update({ where: { id: fresh.id }, data: { createdAt: new Date("2026-03-01T00:00:00Z") } });
    expect((await listPublishedCourses()).map((c) => c.id)).toEqual([fresh.id, mid.id, old.id]);

    // tie: same createdAt on all three -> deterministic by id
    const same = new Date("2026-04-01T00:00:00Z");
    await db.course.updateMany({ data: { createdAt: same } });
    const ids = (await listPublishedCourses()).map((c) => c.id);
    expect(ids).toEqual([old.id, mid.id, fresh.id].sort());
  });

  it("returns an empty list when nothing is published", async () => {
    await makeCourse({ status: "DRAFT" });
    expect(await listPublishedCourses()).toEqual([]);
  });
});

describe("getPublishedCourseBySlug", () => {
  it("returns null for a DRAFT course's slug (Review Focus 4) and for unknown slugs", async () => {
    const draft = await makeCourse({ status: "DRAFT" });
    expect(await getPublishedCourseBySlug(draft.slug)).toBeNull();
    expect(await getPublishedCourseBySlug("no-such-course")).toBeNull();
  });

  it("returns null for empty or non-string input", async () => {
    await makeCourse({ status: "PUBLISHED" });
    expect(await getPublishedCourseBySlug("")).toBeNull();
    expect(await getPublishedCourseBySlug(undefined as unknown as string)).toBeNull();
    expect(await getPublishedCourseBySlug(null as unknown as string)).toBeNull();
    expect(await getPublishedCourseBySlug(42 as unknown as string)).toBeNull();
    expect(await getPublishedCourseBySlug({ contains: "" } as unknown as string)).toBeNull();
  });

  it("unpublishing removes the course from both the list and the slug lookup", async () => {
    const course = await publishedViaService("Prompt Engineering");
    expect(await getPublishedCourseBySlug(course.slug)).not.toBeNull();
    expect((await listPublishedCourses()).map((c) => c.id)).toEqual([course.id]);

    await unpublishCourse(course.id, actorId);
    expect(await getPublishedCourseBySlug(course.slug)).toBeNull();
    expect(await listPublishedCourses()).toEqual([]);

    await publishCourse(course.id, actorId);
    expect(await getPublishedCourseBySlug(course.slug)).not.toBeNull();
  });

  it("returns the outline with modules and lessons in position order, and only outline fields", async () => {
    const course = await makeCourse({ status: "PUBLISHED", lessons: 0 });
    await db.course.update({
      where: { id: course.id },
      data: { thumbnailUrl: "https://example.com/t.png", description: "Full description" },
    });
    await db.module.deleteMany({ where: { courseId: course.id } });
    // inserted out of position order on purpose
    const m2 = await db.module.create({ data: { courseId: course.id, title: "Second", position: 2 } });
    const m1 = await db.module.create({ data: { courseId: course.id, title: "First", position: 1 } });
    await db.lesson.create({ data: { moduleId: m1.id, title: "1.2", position: 2, durationSec: 90 } });
    await db.lesson.create({ data: { moduleId: m1.id, title: "1.1", position: 1 } });
    await db.lesson.create({ data: { moduleId: m2.id, title: "2.1", position: 1, durationSec: 30 } });

    const detail = await getPublishedCourseBySlug(course.slug);
    expect(detail).not.toBeNull();
    expect(detail!.modules.map((m) => m.title)).toEqual(["First", "Second"]);
    expect(detail!.modules[0].lessons.map((l) => l.title)).toEqual(["1.1", "1.2"]);
    expect(detail!.lessonCount).toBe(3);
    expect(detail).toEqual({
      id: course.id,
      slug: course.slug,
      title: course.title,
      summary: "Summary",
      description: "Full description",
      priceBdt: 1000,
      thumbnailUrl: "https://example.com/t.png",
      lessonCount: 3,
      category: "",
      level: "BEGINNER",
      instructorName: "",
      coverTheme: 0,
      isDemo: false,
      totalDurationSec: 120,
      instructorTitle: "",
      instructorBio: "",
      instructorImage: "",
      outcomes: [],
      requirements: [],
      quizCount: 0,
      modules: [
        {
          id: m1.id,
          title: "First",
          lessons: [
            { id: expect.any(String), title: "1.1", durationSec: null, hasQuiz: false, isFreePreview: false },
            { id: expect.any(String), title: "1.2", durationSec: 90, hasQuiz: false, isFreePreview: false },
          ],
        },
        { id: m2.id, title: "Second", lessons: [{ id: expect.any(String), title: "2.1", durationSec: 30, hasQuiz: false, isFreePreview: false }] },
      ],
    });
  });

  it("breaks position ties by id", async () => {
    const course = await makeCourse({ status: "PUBLISHED", lessons: 0 });
    await db.module.deleteMany({ where: { courseId: course.id } });
    const a = await db.module.create({ data: { courseId: course.id, title: "A", position: 1 } });
    const b = await db.module.create({ data: { courseId: course.id, title: "B", position: 1 } });
    const detail = await getPublishedCourseBySlug(course.slug);
    expect(detail!.modules.map((m) => m.id)).toEqual([a.id, b.id].sort());
  });

  it("resolves a Bangla slug passed already URL-decoded", async () => {
    const course = await publishedViaService("এআই কোর্স");
    const detail = await getPublishedCourseBySlug(course.slug);
    expect(detail).not.toBeNull();
    expect(detail!.id).toBe(course.id);
    expect(detail!.title).toBe("এআই কোর্স");
    expect(detail!.slug).toBe(course.slug);
    expect(detail!.modules).toHaveLength(1);
    expect(detail!.modules[0].lessons).toHaveLength(1);
    // the decoded form is what Task 13 passes; the stored slug round-trips exactly
    expect(decodeURIComponent(encodeURIComponent(course.slug))).toBe(course.slug);
    expect(course.slug.length).toBeGreaterThan(0);
  });

  it("resolves a slug built from a ZWJ conjunct title exactly as stored", async () => {
    const title = "র‍্যাগ প্রযুক্তি"; // contains U+200D (ZWJ)
    expect(title).toContain("‍");
    const course = await publishedViaService(title);
    const detail = await getPublishedCourseBySlug(course.slug);
    expect(detail).not.toBeNull();
    expect(detail!.id).toBe(course.id);
    expect(detail!.slug).toBe(course.slug);
    expect(await listPublishedCourses()).toEqual([expect.objectContaining({ slug: course.slug })]);
  });
});
