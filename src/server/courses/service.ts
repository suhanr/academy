import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Prisma, type Course } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { CATEGORIES, LEVELS } from "@/lib/catalog-meta";
import { slugify } from "@/lib/slug";
import { recordAudit } from "@/server/audit";
import { courseInfo } from "@/server/builder/info";
import { canPublish, LIMITS, publishProblems } from "@/server/builder/model";
import { lessonFilePath, removeLessonFileData, writeLessonFile } from "@/server/files/storage";
import { logUnexpected } from "@/server/log";
import { removeVideoFiles } from "@/server/video/storage";
import { CourseError } from "./errors";

export { CourseError } from "./errors";

// These functions do NOT check roles: the guarded server actions do, and pass the acting admin's
// id as `actorId`. Modules, lessons and course details are saved by src/server/builder/course.ts.

const MAX_SLUG_ATTEMPTS = 10;

const title = z.string().trim().min(1).max(LIMITS.title);
const summary = z.string().max(500);
const description = z.string().max(20_000);
const priceBdt = z.number().int().min(0).max(LIMITS.price);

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
/** The course details the builder may change; every key is optional. */
export const factsSchema = z
  .object({
    title,
    summary,
    description,
    priceBdt,
    thumbnailUrl,
    category: z.enum(["", ...CATEGORIES]),
    level: z.enum(LEVELS),
    instructorName: z.string().trim().max(100),
    instructorTitle: z.string().trim().max(150),
    instructorBio: z.string().trim().max(1500),
    instructorImage: z.string().max(300).refine((v) => v === "" || /^\/media\/[a-z0-9]{20,40}(\?v=\d{1,16})?$/.test(v)),
    outcomes: z.string().max(3000),
    requirements: z.string().max(2000),
    sequential: z.boolean(),
  })
  .partial()
  .strict();

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new CourseError("INVALID_INPUT", result.error.issues.map((i) => i.path.join(".") || "input").join(", "));
  }
  return result.data;
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/** Locks the course row until the transaction ends; false when it does not exist. */
export async function lockCourse(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Course" WHERE id = ${id} FOR UPDATE`;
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

/** The generated cover of a course without a picture: the blue one, like the rest of the site. */
const FIRST_COVER = 1;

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
        const course = await tx.course.create({ data: { ...data, slug, coverTheme: FIRST_COVER } });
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

export async function publishCourse(courseId: string, actorId: string): Promise<Course> {
  return db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const draft = await tx.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { title: true, modules: { select: { lessons: { select: { id: true, title: true } } } } },
    });
    const problems = publishProblems({ facts: draft, modules: draft.modules }, await courseInfo(courseId, tx));
    if (problems.noLessons) throw new CourseError("NO_LESSONS", "a course needs at least one lesson to be published");
    if (!canPublish(problems)) throw new CourseError("NOT_READY", "a lesson has no name or no content");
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

/** Removes stored files of rows that are already gone. The rows matter more: a failure is only logged. */
export async function removeStoredFiles(files: { videos: string[]; lessonFiles: string[] }): Promise<void> {
  const results = await Promise.allSettled([...files.videos.map(removeVideoFiles), ...files.lessonFiles.map(removeLessonFileData)]);
  for (const r of results) if (r.status === "rejected") logUnexpected("removeStoredFiles", r.reason);
}

/**
 * Deletes a course with its modules and lessons (DB cascade) and their stored files. Refuses when
 * any enrollment or order exists: Order -> Course is onDelete Restrict, and
 * deleting paying students' access must never happen silently.
 */
export async function deleteCourse(courseId: string, actorId: string): Promise<void> {
  const files = await db.$transaction(async (tx) => {
    // The row lock also serializes with a concurrent enrollment insert (its FK
    // check takes a conflicting lock on this row).
    if (!(await lockCourse(tx, courseId))) throw notFound("course");
    const [enrollments, orders, videos, lessonFiles] = await Promise.all([
      tx.enrollment.count({ where: { courseId } }),
      tx.order.count({ where: { courseId } }),
      tx.video.findMany({ where: { lesson: { module: { courseId } } }, select: { id: true } }),
      tx.lessonFile.findMany({ where: { lesson: { module: { courseId } } }, select: { id: true } }),
    ]);
    if (enrollments > 0 || orders > 0) {
      throw new CourseError("HAS_ENROLLMENTS", "course has enrollments or orders");
    }
    const course = await tx.course.delete({ where: { id: courseId }, select: { slug: true } });
    await recordAudit(
      { actorId, action: "course.delete", entityType: "Course", entityId: courseId, meta: { slug: course.slug } },
      tx,
    );
    return { videos: videos.map((v) => v.id), lessonFiles: lessonFiles.map((f) => f.id) };
  });
  await removeStoredFiles(files);
}

/**
 * A new draft with the same structure and content. Videos (too big), live classes (they have a
 * date) and everything students did stay with the original.
 */
export async function duplicateCourse(courseId: string, newTitle: string, actorId: string): Promise<Course> {
  const source = await db.course.findUnique({
    where: { id: courseId },
    include: {
      flashcards: true,
      modules: {
        include: {
          lessons: {
            include: { video: { select: { id: true } }, quiz: { include: { questions: true } }, practice: true, files: true },
          },
        },
      },
    },
  });
  if (!source) throw notFound("course");
  const { summary, description, priceBdt } = source;
  const copy = await createCourse({ title: newTitle.slice(0, LIMITS.title), summary, description, priceBdt }, actorId);
  const fileIds: Array<[from: string, to: string]> = [];
  await db.$transaction(
    async (tx) => {
      const { thumbnailUrl, category, level, instructorName, instructorTitle, instructorBio, instructorImage, outcomes, requirements, coverTheme, sequential } = source;
      await tx.course.update({
        where: { id: copy.id },
        data: { thumbnailUrl, category, level, instructorName, instructorTitle, instructorBio, instructorImage, outcomes, requirements, coverTheme, sequential },
      });
      await tx.flashcard.createMany({ data: source.flashcards.map(({ front, back, position }) => ({ courseId: copy.id, front, back, position })) });
      for (const m of source.modules) {
        const mod = await tx.module.create({ data: { courseId: copy.id, title: m.title, subtitle: m.subtitle, position: m.position }, select: { id: true } });
        for (const l of m.lessons) {
          const lesson = await tx.lesson.create({
            data: {
              moduleId: mod.id,
              title: l.title,
              description: l.description,
              body: l.body,
              blocks: l.blocks,
              isFreePreview: l.isFreePreview,
              position: l.position,
              // A length that came from the video would be wrong for the next one.
              durationSec: l.video ? null : l.durationSec,
              ...(l.quiz
                ? {
                    quiz: {
                      create: {
                        passPercent: l.quiz.passPercent,
                        timeLimitMin: l.quiz.timeLimitMin,
                        negativePercent: l.quiz.negativePercent,
                        questions: { create: l.quiz.questions.map(({ text, options, correctIndex, explanation, position }) => ({ text, options, correctIndex, explanation, position })) },
                      },
                    },
                  }
                : {}),
              ...(l.practice
                ? { practice: { create: { kind: l.practice.kind, title: l.practice.title, hint: l.practice.hint, data: l.practice.data as Prisma.InputJsonValue } } }
                : {}),
            },
            select: { id: true },
          });
          for (const f of l.files) {
            const { title: fileTitle, fileName, mimeType, sizeBytes, position } = f;
            const file = await tx.lessonFile.create({ data: { lessonId: lesson.id, title: fileTitle, fileName, mimeType, sizeBytes, position }, select: { id: true } });
            fileIds.push([f.id, file.id]);
          }
        }
      }
      await recordAudit({ actorId, action: "course.duplicate", entityType: "Course", entityId: copy.id, meta: { from: courseId } }, tx);
    },
    { timeout: 30_000 },
  );
  for (const [from, to] of fileIds) {
    try {
      await writeLessonFile(to, await readFile(lessonFilePath(from)));
    } catch (e) {
      // The original's file is missing on disk: leave the row out rather than offer a dead download.
      logUnexpected("duplicateCourse.file", e);
      await db.lessonFile.delete({ where: { id: to } }).catch(() => undefined);
    }
  }
  return copy;
}
