import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { lessonBlocks, LESSON_BLOCKS } from "@/lib/lesson-blocks";
import { recordAudit, recordTyping } from "@/server/audit";
import { CourseError, factsSchema, lockCourse, parse, removeStoredFiles } from "@/server/courses/service";
import { courseInfo } from "./info";
import { EMPTY_INFO, hasContent, introOf, isPrecious, LIMITS, type BuilderCourse, type BuilderModule, type Facts } from "./model";

// Loading and saving the course builder's document. These functions do NOT check roles: the
// guarded actions do.

const byPosition = [{ position: "asc" }, { id: "asc" }] as const;

const structure = {
  orderBy: [...byPosition],
  select: {
    id: true,
    title: true,
    subtitle: true,
    position: true,
    lessons: { orderBy: [...byPosition], select: { id: true, title: true, description: true, body: true, blocks: true, isFreePreview: true, position: true } },
  },
} satisfies Prisma.Course$modulesArgs;

export async function getBuilderCourse(courseId: string): Promise<BuilderCourse | null> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true, slug: true, status: true, updatedAt: true, coverTheme: true,
      title: true, summary: true, description: true, priceBdt: true, thumbnailUrl: true, category: true, level: true,
      instructorName: true, instructorTitle: true, instructorBio: true, instructorImage: true, outcomes: true, requirements: true, sequential: true,
      modules: structure,
      _count: { select: { enrollments: true } },
    },
  });
  if (!course) return null;
  const info = await courseInfo(courseId);
  const { id, slug, status, updatedAt, coverTheme, modules, _count, ...facts } = course;
  return {
    id, slug, status, coverTheme, info,
    revision: updatedAt.getTime(),
    enrolled: _count.enrollments,
    doc: {
      facts: facts satisfies Facts,
      modules: modules.map((m) => ({
        id: m.id,
        title: m.title,
        subtitle: m.subtitle,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          intro: introOf(l),
          isFreePreview: l.isFreePreview,
          // Older lessons have content that nobody ever "placed": the builder shows it all the same.
          blocks: lessonBlocks(l.blocks, hasContent(info[l.id] ?? EMPTY_INFO)).map((b) => b.kind),
        })),
      })),
    },
  };
}

const rowId = z.string().regex(/^[a-z0-9]{20,40}$/);
// Names may be empty while the trainer is still typing; publishing asks for them.
const rowTitle = z.string().trim().max(LIMITS.title);
const saveSchema = z
  .object({
    revision: z.number().int(),
    facts: factsSchema.optional(),
    modules: z
      .array(
        z
          .object({
            id: rowId,
            title: rowTitle,
            subtitle: rowTitle,
            lessons: z
              .array(z.object({ id: rowId, title: rowTitle, intro: z.string().trim().max(20_000), blocks: z.array(z.enum(LESSON_BLOCKS)).max(LESSON_BLOCKS.length), isFreePreview: z.boolean() }).strict())
              .max(LIMITS.lessons),
          })
          .strict(),
      )
      .max(LIMITS.modules)
      .optional(),
    /** Lessons with content or student work that the trainer agreed to lose. */
    confirmed: z.array(rowId).max(LIMITS.lessons).default([]),
  })
  .strict();
export type SaveCourseInput = { revision: number; facts?: Partial<Facts>; modules?: BuilderModule[]; confirmed?: string[] };

type OldModule = Prisma.ModuleGetPayload<{ select: (typeof structure)["select"] }>;

type Shape = Array<{ id: string; lessons: Array<{ id: string }> }>;
const lessonPlaces = (modules: Shape) => modules.flatMap((m) => m.lessons.map((l) => ({ id: l.id, place: `${m.id}/${l.id}` })));
const modulePlaces = (modules: Shape) => modules.map((m) => ({ id: m.id, place: m.id }));

/**
 * True when rows that exist before and after changed their order. Position numbers alone do not say
 * that: they also shift when a neighbour is added or removed.
 */
function moved(before: Array<{ id: string; place: string }>, after: Array<{ id: string; place: string }>): boolean {
  const was = new Set(before.map((x) => x.id));
  const is = new Set(after.map((x) => x.id));
  return before.filter((x) => is.has(x.id)).map((x) => x.place).join() !== after.filter((x) => was.has(x.id)).map((x) => x.place).join();
}

/** What has to change in the database so that it looks like `next`. */
function diffStructure(old: OldModule[], next: BuilderModule[]) {
  const oldModules = new Map(old.map((m) => [m.id, m]));
  const oldLessons = new Map(old.flatMap((m) => m.lessons.map((l) => [l.id, { ...l, moduleId: m.id }] as const)));
  const modules = next.map((m, position) => ({ id: m.id, was: oldModules.get(m.id), data: { title: m.title, subtitle: m.subtitle, position } }));
  const lessons = next.flatMap((m) =>
    m.lessons.map((l, position) => ({
      id: l.id,
      was: oldLessons.get(l.id),
      data: { moduleId: m.id, title: l.title, description: l.intro || null, blocks: [...new Set(l.blocks)], isFreePreview: l.isFreePreview, position },
    })),
  );
  const same = (was: object, data: object) => Object.entries(data).every(([k, v]) => JSON.stringify((was as Record<string, unknown>)[k]) === JSON.stringify(v));
  const kept = new Set([...modules, ...lessons].map((x) => x.id));
  return {
    unique: kept.size === modules.length + lessons.length,
    modules: modules.filter((m) => !m.was || !same(m.was, m.data)),
    lessons: lessons.filter((l) => !l.was || !same(l.was, l.data)),
    goneModules: old.filter((m) => !kept.has(m.id)).map((m) => m.id),
    goneLessons: [...oldLessons.keys()].filter((id) => !kept.has(id)),
    modulesMoved: moved(modulePlaces(old), modulePlaces(next)),
    lessonsMoved: moved(lessonPlaces(old), lessonPlaces(next)),
  };
}

/**
 * Makes the course look like the builder's document: facts, modules, lessons, their order, names,
 * blocks and free previews. New rows come with ids made in the browser.
 *
 * `revision` is the state the builder started from. When someone else changed the course since, the
 * save is refused with CONFLICT, unless the course already looks as asked: then this is the repeat of
 * a save whose answer got lost. A lesson with content or student work is deleted only when it is
 * listed in `confirmed`; otherwise that content appeared behind the trainer's back, also a CONFLICT.
 */
export async function saveCourse(courseId: string, input: SaveCourseInput, actorId: string): Promise<{ revision: number }> {
  const data = parse(saveSchema, input);
  const done = await db.$transaction(
    async (tx) => {
      if (!(await lockCourse(tx, courseId))) throw new CourseError("NOT_FOUND", "course not found");
      const course = await tx.course.findUniqueOrThrow({ where: { id: courseId } });
      const facts = Object.fromEntries(Object.entries(data.facts ?? {}).filter(([k, v]) => v !== undefined && course[k as keyof Facts] !== v));
      const fields = Object.keys(facts);
      const old = data.modules ? await tx.module.findMany({ where: { courseId }, ...structure }) : [];
      const diff = diffStructure(old, data.modules ?? []);
      if (!diff.unique) throw new CourseError("INVALID_INPUT", "an id is used twice");

      const revision = course.updatedAt.getTime();
      const changes = fields.length + diff.modules.length + diff.lessons.length + diff.goneModules.length + diff.goneLessons.length;
      if (changes === 0) return { revision, files: null };
      if (revision !== data.revision) throw new CourseError("CONFLICT", "changed in another tab");

      const newIds = [...diff.modules, ...diff.lessons].filter((x) => !x.was).map((x) => x.id);
      if (newIds.length > 0) {
        const taken = (await tx.module.count({ where: { id: { in: newIds } } })) + (await tx.lesson.count({ where: { id: { in: newIds } } }));
        if (taken > 0) throw new CourseError("INVALID_INPUT", "an id belongs to another course");
      }
      const files = await deletableFiles(tx, courseId, diff.goneLessons, new Set(data.confirmed));

      // Modules first (lessons may move into new ones), deletions last (lessons may move out).
      for (const m of diff.modules) {
        if (m.was) await tx.module.update({ where: { id: m.id }, data: m.data });
        else await tx.module.create({ data: { id: m.id, courseId, ...m.data } });
      }
      for (const l of diff.lessons) {
        if (l.was) await tx.lesson.update({ where: { id: l.id }, data: l.data });
        else await tx.lesson.create({ data: { id: l.id, ...l.data } });
      }
      await tx.lesson.deleteMany({ where: { id: { in: diff.goneLessons } } });
      await tx.module.deleteMany({ where: { id: { in: diff.goneModules } } });
      // Always later than before, even within one millisecond: the time is the revision.
      const updatedAt = new Date(Math.max(Date.now(), revision + 1));
      await tx.course.update({ where: { id: courseId }, data: { ...facts, updatedAt } });
      await auditSave(tx, courseId, actorId, fields, diff);
      return { revision: updatedAt.getTime(), files };
    },
    { timeout: 20_000 },
  );
  if (done.files) await removeStoredFiles(done.files);
  return { revision: done.revision };
}

async function deletableFiles(tx: Prisma.TransactionClient, courseId: string, lessonIds: string[], confirmed: ReadonlySet<string>) {
  if (lessonIds.length === 0) return null;
  const info = await courseInfo(courseId, tx);
  if (lessonIds.some((id) => !confirmed.has(id) && isPrecious(info[id]))) throw new CourseError("CONFLICT", "a deleted lesson holds content");
  const where = { lessonId: { in: lessonIds } };
  const [videos, lessonFiles] = await Promise.all([tx.video.findMany({ where, select: { id: true } }), tx.lessonFile.findMany({ where, select: { id: true } })]);
  return { videos: videos.map((v) => v.id), lessonFiles: lessonFiles.map((f) => f.id) };
}

/** One entry per kind of change, so the log reads like what the trainer did. Names and texts save while they are typed. */
async function auditSave(tx: Prisma.TransactionClient, courseId: string, actorId: string, fields: string[], diff: ReturnType<typeof diffStructure>): Promise<void> {
  const log = (action: string, entityType: string, entityId: string, meta?: Record<string, unknown>) => recordAudit({ actorId, action, entityType, entityId, meta }, tx);
  const typed = (action: string, entityType: string, entityId: string, meta: Record<string, unknown>) => recordTyping({ actorId, action, entityType, entityId, meta }, tx);
  if (fields.length > 0) await typed("course.update", "Course", courseId, { fields });
  for (const m of diff.modules) {
    if (!m.was) await log("module.add", "Module", m.id, { courseId });
    else if (m.was.title !== m.data.title || m.was.subtitle !== m.data.subtitle) await typed("module.rename", "Module", m.id, { courseId });
  }
  for (const l of diff.lessons) {
    if (!l.was) {
      await log("lesson.add", "Lesson", l.id, { moduleId: l.data.moduleId, courseId });
      continue;
    }
    const changed = (["title", "description", "blocks"] as const).filter((k) => JSON.stringify(l.was![k]) !== JSON.stringify(l.data[k]));
    if (changed.length > 0) await typed("lesson.update", "Lesson", l.id, { fields: changed, courseId });
    if (l.was.isFreePreview !== l.data.isFreePreview) await log(l.data.isFreePreview ? "lesson.previewOn" : "lesson.previewOff", "Lesson", l.id);
  }
  for (const id of diff.goneLessons) await log("lesson.delete", "Lesson", id, { courseId });
  for (const id of diff.goneModules) await log("module.delete", "Module", id, { courseId });
  if (diff.modulesMoved) await log("module.reorder", "Course", courseId);
  if (diff.lessonsMoved) await log("lesson.reorder", "Course", courseId);
}
