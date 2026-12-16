import { randomBytes } from "node:crypto";
import { Prisma, type Course, type Lesson, type Module } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { CATEGORIES, COVER_THEMES, LEVELS } from "@/lib/catalog-meta";
import { slugify } from "@/lib/slug";
import { recordAudit } from "@/server/audit";
import { removeVideoFiles } from "@/server/video/storage";
import { CourseError } from "./errors";

export { CourseError } from "./errors";

// These functions do NOT check roles: the guarded server actions (Task 12) do,
// and pass the acting admin's id as `actorId`.

const MAX_SLUG_ATTEMPTS = 10;
const MAX_PRICE_BDT = 10_000_000;
const MAX_LESSON_SECONDS = 24 * 60 * 60;

const title = z.string().trim().min(1).max(200);
const summary = z.string().max(500);
const description = z.string().max(20_000);
const priceBdt = z.number().int().min(0).max(MAX_PRICE_BDT);

/** null, an absolute http(s) URL, or a site-relative path starting with a single "/". */
const thumbnailUrl = z
  .string()
  .max(2048)
  .refine((v) => {
    if (/[\u0000-\u001F\u007F\\]/.test(v)) return false;
    if (v.startsWith("/")) return !v.startsWith("//");
    try {
      const u = new URL(v);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  })
  .nullable();

const createSchema = z.object({ title, summary, description, priceBdt });
const metaFields = {
  category: z.enum(["", ...CATEGORIES]),
  level: z.enum(LEVELS),
  instructorName: z.string().trim().max(100),
  instructorTitle: z.string().trim().max(150),
  instructorBio: z.string().trim().max(1500),
  instructorImage: z.string().max(300).refine((v) => v === "" || /^\/media\/[a-z0-9]{20,40}(\?v=\d{1,16})?$/.test(v)),
  outcomes: z.string().max(3000),
  requirements: z.string().max(2000),
  coverTheme: z.number().int().min(0).max(COVER_THEMES - 1),
};
const patchSchema = z
  .object({ title, summary, description, priceBdt, thumbnailUrl, ...metaFields })
  .partial()
  .strict();
const lessonSchema = z.object({
  title,
  description: description.optional(),
  durationSec: z.number().int().min(0).max(MAX_LESSON_SECONDS).optional(),
});

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new CourseError("INVALID_INPUT", result.error.issues.map((i) => i.path.join(".") || "input").join(", "));
  }
  return result.data;
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/** Locks one parent row until the transaction ends; false when it does not exist. */
async function lockCourse(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Course" WHERE id = ${id} FOR UPDATE`;
  return rows.length > 0;
}

async function lockModule(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Module" WHERE id = ${id} FOR UPDATE`;
  return rows.length > 0;
}

function notFound(what: string): CourseError {
  return new CourseError("NOT_FOUND", `${what} not found`);
}

/** First free slug among `base`, `base-2`, `base-3`, ... given what is in the DB right now. */
async function nextFreeSlug(base: string): Promise<string> {
  const rows = await db.course.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

function randomSuffix(): string {
  // 6 chars of [a-z0-9]
  return Array.from(randomBytes(6), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
}

export async function createCourse(
  input: { title: string; summary: string; description: string; priceBdt: number },
  actorId: string,
): Promise<Course> {
  const data = parse(createSchema, input);
  const base = slugify(data.title) || `course-${randomSuffix()}`;

  // Two simultaneous creations can pick the same free slug; the unique index
  // rejects the loser (P2002), which then re-reads the DB and takes the next suffix.
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const slug = await nextFreeSlug(base);
    try {
      return await db.$transaction(async (tx) => {
        const course = await tx.course.create({ data: { ...data, slug } });
        await recordAudit(
          { actorId, action: "course.create", entityType: "Course", entityId: course.id, meta: { slug } },
          tx,
        );
        return course;
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new CourseError("INVALID_INPUT", "could not allocate a unique slug");
}

export async function updateCourse(
  courseId: string,
  patch: Partial<{
    title: string;
    summary: string;
    description: string;
    priceBdt: number;
    thumbnailUrl: string | null;
    category: string;
    level: (typeof LEVELS)[number];
    instructorName: string;
    instructorTitle: string;
    instructorBio: string;
    instructorImage: string;
    outcomes: string;
    requirements: string;
    coverTheme: number;
  }>,
  actorId: string,
): Promise<Course> {
  const parsed = parse(patchSchema, patch);
  // Only keys that were actually provided are applied (undefined means "not provided").
  const data = Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined));
  const fields = Object.keys(data);
  if (fields.length === 0) throw new CourseError("INVALID_INPUT", "empty patch");

  return db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const course = await tx.course.update({ where: { id: courseId }, data });
    await recordAudit(
      { actorId, action: "course.update", entityType: "Course", entityId: courseId, meta: { fields } },
      tx,
    );
    return course;
  });
}

export async function publishCourse(courseId: string, actorId: string): Promise<Course> {
  return db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const lessons = await tx.lesson.count({ where: { module: { courseId } } });
    if (lessons === 0) throw new CourseError("NO_LESSONS", "a course needs at least one lesson to be published");
    const course = await tx.course.update({ where: { id: courseId }, data: { status: "PUBLISHED" } });
    await recordAudit({ actorId, action: "course.publish", entityType: "Course", entityId: courseId }, tx);
    return course;
  });
}

export async function unpublishCourse(courseId: string, actorId: string): Promise<Course> {
  return db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const course = await tx.course.update({ where: { id: courseId }, data: { status: "DRAFT" } });
    await recordAudit({ actorId, action: "course.unpublish", entityType: "Course", entityId: courseId }, tx);
    return course;
  });
}

// Positions: appended at max(position)+1 (0 when empty). The parent row is
// locked (FOR UPDATE) while computing the position, so concurrent adds to the
// same parent queue up and never tie; they also queue behind reorders.

export async function addModule(courseId: string, moduleTitle: string, actorId: string): Promise<Module> {
  const t = parse(title, moduleTitle);
  return db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const last = await tx.module.aggregate({ where: { courseId }, _max: { position: true } });
    const mod = await tx.module.create({
      data: { courseId, title: t, position: (last._max.position ?? -1) + 1 },
    });
    await recordAudit(
      { actorId, action: "module.add", entityType: "Module", entityId: mod.id, meta: { courseId } },
      tx,
    );
    return mod;
  });
}

export async function addLesson(
  moduleId: string,
  input: { title: string; description?: string; durationSec?: number },
  actorId: string,
): Promise<Lesson> {
  const data = parse(lessonSchema, input);
  return db.$transaction(async (tx) => {
    if (!(await lockModule(tx, moduleId))) throw notFound("module");
    const parent = await tx.module.findUniqueOrThrow({ where: { id: moduleId }, select: { courseId: true } });
    const last = await tx.lesson.aggregate({ where: { moduleId }, _max: { position: true } });
    const lesson = await tx.lesson.create({
      data: {
        moduleId,
        title: data.title,
        description: data.description ?? null,
        durationSec: data.durationSec ?? null,
        position: (last._max.position ?? -1) + 1,
      },
    });
    await recordAudit(
      {
        actorId,
        action: "lesson.add",
        entityType: "Lesson",
        entityId: lesson.id,
        meta: { moduleId, courseId: parent.courseId },
      },
      tx,
    );
    return lesson;
  });
}

function assertSameIdSet(orderedIds: unknown, currentIds: string[]): asserts orderedIds is string[] {
  const ok =
    Array.isArray(orderedIds) &&
    orderedIds.every((id) => typeof id === "string") &&
    new Set(orderedIds).size === orderedIds.length &&
    orderedIds.length === currentIds.length &&
    currentIds.every((id) => (orderedIds as string[]).includes(id));
  if (!ok) throw new CourseError("INVALID_ORDER", "orderedIds must list every current id exactly once");
}

export async function reorderModules(courseId: string, orderedIds: string[], actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const current = await tx.module.findMany({ where: { courseId }, select: { id: true } });
    assertSameIdSet(orderedIds, current.map((m) => m.id));
    for (const [position, id] of orderedIds.entries()) {
      await tx.module.update({ where: { id }, data: { position } });
    }
    await recordAudit(
      { actorId, action: "module.reorder", entityType: "Course", entityId: courseId, meta: { orderedIds } },
      tx,
    );
  });
}

export async function reorderLessons(moduleId: string, orderedIds: string[], actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    if (!(await lockModule(tx, moduleId))) throw notFound("module");
    const current = await tx.lesson.findMany({ where: { moduleId }, select: { id: true } });
    assertSameIdSet(orderedIds, current.map((l) => l.id));
    for (const [position, id] of orderedIds.entries()) {
      await tx.lesson.update({ where: { id }, data: { position } });
    }
    await recordAudit(
      { actorId, action: "lesson.reorder", entityType: "Module", entityId: moduleId, meta: { orderedIds } },
      tx,
    );
  });
}

/**
 * Deletes a course with its modules and lessons (DB cascade). Refuses when any
 * enrollment or order exists: Order -> Course is onDelete Restrict, and
 * deleting paying students' access must never happen silently.
 */
export async function deleteCourse(courseId: string, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    // The row lock also serializes with a concurrent enrollment insert (its FK
    // check takes a conflicting lock on this row).
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const [enrollments, orders] = await Promise.all([
      tx.enrollment.count({ where: { courseId } }),
      tx.order.count({ where: { courseId } }),
    ]);
    if (enrollments > 0 || orders > 0) {
      throw new CourseError("HAS_ENROLLMENTS", "course has enrollments or orders");
    }
    const course = await tx.course.delete({ where: { id: courseId }, select: { slug: true } });
    await recordAudit(
      { actorId, action: "course.delete", entityType: "Course", entityId: courseId, meta: { slug: course.slug } },
      tx,
    );
  });
}

const lessonPatchSchema = z
  .object({
    title,
    description: description.nullable(),
    durationSec: z.number().int().min(0).max(MAX_LESSON_SECONDS).nullable(),
  })
  .partial()
  .strict();

/** Edits a lesson's title, description or length. Only the keys given are changed. */
export async function updateLesson(
  lessonId: string,
  patch: Partial<{ title: string; description: string | null; durationSec: number | null }>,
  actorId: string,
): Promise<Lesson> {
  const parsed = parse(lessonPatchSchema, patch);
  const data = Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined));
  const fields = Object.keys(data);
  if (fields.length === 0) throw new CourseError("INVALID_INPUT", "empty patch");
  return db.$transaction(async (tx) => {
    const existing = await tx.lesson.findUnique({ where: { id: lessonId }, select: { id: true } });
    if (!existing) throw notFound("lesson");
    const lesson = await tx.lesson.update({ where: { id: lessonId }, data });
    await recordAudit({ actorId, action: "lesson.update", entityType: "Lesson", entityId: lessonId, meta: { fields } }, tx);
    return lesson;
  });
}

/** Deletes a lesson with its video, quiz and the students' progress on it. */
export async function deleteLesson(lessonId: string, actorId: string): Promise<void> {
  const videoIds = await db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, module: { select: { courseId: true } }, video: { select: { id: true } } },
    });
    if (!lesson) throw notFound("lesson");
    await tx.lesson.delete({ where: { id: lessonId } });
    await recordAudit(
      { actorId, action: "lesson.delete", entityType: "Lesson", entityId: lessonId, meta: { courseId: lesson.module.courseId } },
      tx,
    );
    return lesson.video ? [lesson.video.id] : [];
  });
  await Promise.all(videoIds.map((id) => removeVideoFiles(id)));
}

export async function renameModule(moduleId: string, moduleTitle: string, actorId: string): Promise<Module> {
  const t = parse(title, moduleTitle);
  return db.$transaction(async (tx) => {
    if (!(await lockModule(tx, moduleId))) throw notFound("module");
    const mod = await tx.module.update({ where: { id: moduleId }, data: { title: t } });
    await recordAudit({ actorId, action: "module.rename", entityType: "Module", entityId: moduleId }, tx);
    return mod;
  });
}

/** Deletes a module with all its lessons (and their videos, quizzes and progress). */
export async function deleteModule(moduleId: string, actorId: string): Promise<void> {
  const videoIds = await db.$transaction(async (tx) => {
    if (!(await lockModule(tx, moduleId))) throw notFound("module");
    const mod = await tx.module.findUniqueOrThrow({
      where: { id: moduleId },
      select: { courseId: true, lessons: { select: { video: { select: { id: true } } } } },
    });
    await tx.module.delete({ where: { id: moduleId } });
    await recordAudit(
      { actorId, action: "module.delete", entityType: "Module", entityId: moduleId, meta: { courseId: mod.courseId } },
      tx,
    );
    return mod.lessons.flatMap((l) => (l.video ? [l.video.id] : []));
  });
  await Promise.all(videoIds.map((id) => removeVideoFiles(id)));
}
