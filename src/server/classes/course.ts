import type { Prisma } from "@prisma/client";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";
import { LIVE_COURSE } from "@/content/live-course";
import { recordAudit } from "@/server/audit";
import { lockCourse } from "@/server/courses/service";
import { removeLessonFileData } from "@/server/files/storage";
import { logUnexpected } from "@/server/log";
import { ClassError } from "./errors";
import { relayCourse } from "./routine";

// The one live course. Its modules and lessons are the outline: one lesson is the topic of one
// class. These functions do NOT check roles; the guarded actions do.

const byPosition = [{ position: "asc" }, { id: "asc" }] as const;

export type Topic = { id: string; key: string; number: number; title: string; description: string; files: Array<{ id: string; title: string; fileName: string; sizeBytes: number }> };
export type LiveModule = { id: string; title: string; subtitle: string; topics: Topic[] };
export type LiveCourse = NonNullable<Awaited<ReturnType<typeof getLiveCourse>>>;

/** The live course with its outline, drafts included: public pages must look at `status`. */
export const getLiveCourse = cache(async () => {
  const course = await db.course.findFirst({
    where: { kind: "LIVE" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true, slug: true, status: true, title: true, summary: true, description: true, priceBdt: true, outcomes: true, requirements: true,
      instructorName: true, instructorTitle: true, instructorBio: true, instructorImage: true,
      modules: {
        orderBy: [...byPosition],
        select: {
          id: true, title: true, subtitle: true,
          lessons: { orderBy: [...byPosition], select: { id: true, key: true, title: true, description: true, files: { orderBy: [...byPosition], select: { id: true, title: true, fileName: true, sizeBytes: true } } } },
        },
      },
    },
  });
  if (!course) return null;
  let number = 0;
  const modules: LiveModule[] = course.modules.map(({ lessons, ...m }) => ({ ...m, topics: lessons.map((l) => ({ ...l, description: l.description ?? "", number: ++number })) }));
  return { ...course, modules, classCount: number };
});

/** Only what visitors may see. */
export async function getPublishedLiveCourse(): Promise<LiveCourse | null> {
  const course = await getLiveCourse();
  return course?.status === "PUBLISHED" ? course : null;
}

/** Starts the live course with the texts of src/content/live-course.ts, as a draft the owner then edits. */
export async function createLiveCourse(actorId: string): Promise<string> {
  return db.$transaction(async (tx) => {
    // Two presses of the button make one course.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('live-course'))`;
    const known = await tx.course.findFirst({ where: { kind: "LIVE" }, select: { id: true } });
    if (known) return known.id;
    const { stages, slug, ...facts } = LIVE_COURSE;
    // The trainer is the same person as in the course that is already there.
    const other = await tx.course.findFirst({ where: { instructorName: { not: "" } }, orderBy: { createdAt: "asc" }, select: { instructorName: true, instructorTitle: true, instructorBio: true, instructorImage: true } });
    const taken = await tx.course.findUnique({ where: { slug }, select: { id: true } });
    const course = await tx.course.create({
      data: {
        ...facts, ...other, kind: "LIVE", status: "DRAFT", sequential: false, coverTheme: 1,
        slug: taken ? `${slug}-${Date.now().toString(36)}` : slug,
        modules: { create: stages.map((m, i) => ({ title: m.title, subtitle: m.subtitle, position: i, lessons: { create: m.modules.map((l, k) => ({ key: l.key, title: l.title, description: l.description, position: k })) } })) },
      },
      select: { id: true },
    });
    await recordAudit({ actorId, action: "course.create", entityType: "Course", entityId: course.id, meta: { kind: "LIVE" } }, tx);
    return course.id;
  });
}

/** True when a live course still has an outline from before the fourteen modules. */
export const hasOldOutline = (course: LiveCourse): boolean => !course.modules.some((m) => m.topics.some((x) => x.key));

/**
 * Puts the fourteen modules of src/content/live-course.ts in the place of the outline that is there.
 * The fee, the teacher and the slots stay. The classes keep their rows, so dates, files and homework
 * stay too; what hung on a class too many moves to the last one. Not once students
 * have had a class: then their past would get other names.
 */
export async function placeSyllabus(courseId: string, actorId: string, now: Date = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw new ClassError("NOT_FOUND");
    const course = await tx.course.findFirst({ where: { id: courseId, kind: "LIVE" }, select: { modules: { orderBy: [...byPosition], select: { id: true, lessons: { orderBy: [...byPosition], select: { id: true } } } } } });
    if (!course) throw new ClassError("NOT_FOUND");
    if ((await tx.classMeeting.count({ where: { lesson: { module: { courseId } }, startsAt: { lte: now }, cancelled: false, batch: { enrollments: { some: {} } } } })) > 0) throw new ClassError("BEGUN");
    const old = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    let at = 0;
    let last = "";
    for (const [i, stage] of LIVE_COURSE.stages.entries()) {
      const { id: moduleId } = await tx.module.create({ data: { courseId, title: stage.title, subtitle: stage.subtitle, position: i }, select: { id: true } });
      for (const [position, m] of stage.modules.entries()) {
        const data = { moduleId, position, key: m.key, title: m.title, description: m.description };
        const id = old[at++];
        last = (id ? await tx.lesson.update({ where: { id }, data, select: { id: true } }) : await tx.lesson.create({ data, select: { id: true } })).id;
      }
    }
    const extra = old.slice(at);
    await tx.lessonFile.updateMany({ where: { lessonId: { in: extra } }, data: { lessonId: last } });
    await tx.assignment.updateMany({ where: { lessonId: { in: extra } }, data: { lessonId: last } });
    await dropTopics(tx, courseId, extra, now);
    await tx.module.deleteMany({ where: { id: { in: course.modules.map((m) => m.id) } } });
    const { title, summary, description, outcomes, requirements } = LIVE_COURSE;
    await tx.course.update({ where: { id: courseId }, data: { title, summary, description, outcomes, requirements } });
    await relayCourse(tx, courseId, now);
    await recordAudit({ actorId, action: "course.outline", entityType: "Course", entityId: courseId, meta: { do: "place" } }, tx);
  }, { timeout: 20_000 });
}

export const liveFactsSchema = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(500),
  description: z.string().trim().max(20_000),
  priceBdt: z.number().int().min(0).max(1_000_000),
  outcomes: z.string().trim().max(3000),
  requirements: z.string().trim().max(2000),
  instructorName: z.string().trim().max(100),
  instructorTitle: z.string().trim().max(150),
  instructorBio: z.string().trim().max(1500),
  instructorImage: z.string().max(300).refine((v) => v === "" || /^\/media\/[a-z0-9]{20,40}(\?v=\d{1,16})?$/.test(v)),
});

/** Only the facts that are given change. A changed fee counts for admissions from now on; orders already made keep theirs. */
export async function saveLiveFacts(courseId: string, input: Partial<z.input<typeof liveFactsSchema>>, actorId: string): Promise<void> {
  const parsed = liveFactsSchema.partial().safeParse(input);
  if (!parsed.success) throw new ClassError("INVALID_INPUT");
  const { count } = await db.course.updateMany({ where: { id: courseId, kind: "LIVE" }, data: parsed.data });
  if (count === 0) throw new ClassError("NOT_FOUND");
  await recordAudit({ actorId, action: "course.update", entityType: "Course", entityId: courseId, meta: parsed.data.priceBdt === undefined ? undefined : { priceBdt: parsed.data.priceBdt } });
}

/** Public or not. A course needs at least one class to be shown. */
export async function setLivePublished(courseId: string, published: boolean, actorId: string): Promise<void> {
  if (published && (await db.lesson.count({ where: { module: { courseId } } })) === 0) throw new ClassError("NOT_READY");
  const { count } = await db.course.updateMany({ where: { id: courseId, kind: "LIVE" }, data: { status: published ? "PUBLISHED" : "DRAFT" } });
  if (count === 0) throw new ClassError("NOT_FOUND");
  await recordAudit({ actorId, action: published ? "course.publish" : "course.unpublish", entityType: "Course", entityId: courseId });
}

const id = z.string().min(1).max(64);
const title = z.string().trim().min(1).max(200);
const by = z.union([z.literal(1), z.literal(-1)]);
export const outlineOp = z.discriminatedUnion("do", [
  z.object({ do: z.literal("addModule"), title }),
  z.object({ do: z.literal("module"), id, title, subtitle: z.string().trim().max(200) }),
  z.object({ do: z.literal("moveModule"), id, by }),
  z.object({ do: z.literal("dropModule"), id }),
  z.object({ do: z.literal("addTopic"), id, title }),
  z.object({ do: z.literal("topic"), id, title, description: z.string().trim().max(5000) }),
  z.object({ do: z.literal("moveTopic"), id, by }),
  z.object({ do: z.literal("dropTopic"), id }),
]);
export type OutlineOp = z.input<typeof outlineOp>;

async function dropTopics(tx: Prisma.TransactionClient, courseId: string, ids: string[], now: Date): Promise<string[]> {
  if (ids.length === 0) return [];
  const topics = await tx.lesson.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, files: { select: { id: true } } } });
  await relayCourse(tx, courseId, now, ids);
  // A class that was held stays in everyone's routine under its own name; the coming one goes.
  await tx.classMeeting.deleteMany({ where: { lessonId: { in: ids }, startsAt: { gt: now } } });
  for (const t of topics) await tx.classMeeting.updateMany({ where: { lessonId: t.id }, data: { title: t.title } });
  await tx.lesson.deleteMany({ where: { id: { in: ids } } });
  return topics.flatMap((t) => t.files.map((f) => f.id));
}

/** Changes one thing in the outline and lays the coming classes of every slot out again. */
export async function editOutline(courseId: string, input: OutlineOp, actorId: string, now: Date = new Date()): Promise<void> {
  const parsed = outlineOp.safeParse(input);
  if (!parsed.success) throw new ClassError("INVALID_INPUT");
  const op = parsed.data;
  const files = await db.$transaction(async (tx) => {
    if (!(await lockCourse(tx, courseId))) throw new ClassError("NOT_FOUND");
    const modules = await tx.module.findMany({
      where: { courseId, course: { kind: "LIVE" } },
      orderBy: [...byPosition],
      select: { id: true, lessons: { orderBy: [...byPosition], select: { id: true } } },
    });
    const at = (moduleId: string) => {
      const i = modules.findIndex((m) => m.id === moduleId);
      if (i < 0) throw new ClassError("NOT_FOUND");
      return i;
    };
    const find = (lessonId: string) => {
      const m = modules.findIndex((x) => x.lessons.some((l) => l.id === lessonId));
      if (m < 0) throw new ClassError("NOT_FOUND");
      return { m, k: modules[m].lessons.findIndex((l) => l.id === lessonId) };
    };
    let gone: string[] = [];
    switch (op.do) {
      case "addModule":
        if (modules.length >= 60) throw new ClassError("INVALID_INPUT");
        await tx.module.create({ data: { courseId, title: op.title, position: modules.length } });
        break;
      case "module":
        at(op.id);
        await tx.module.update({ where: { id: op.id }, data: { title: op.title, subtitle: op.subtitle } });
        break;
      case "moveModule": {
        const i = at(op.id);
        const to = i + op.by;
        if (to < 0 || to >= modules.length) return [];
        [modules[i], modules[to]] = [modules[to], modules[i]];
        break;
      }
      case "dropModule": {
        const [m] = modules.splice(at(op.id), 1);
        gone = await dropTopics(tx, courseId, m.lessons.map((l) => l.id), now);
        await tx.module.delete({ where: { id: m.id } });
        break;
      }
      case "addTopic": {
        const m = modules[at(op.id)];
        if (modules.reduce((n, x) => n + x.lessons.length, 0) >= 200) throw new ClassError("INVALID_INPUT");
        await tx.lesson.create({ data: { moduleId: m.id, title: op.title, description: "", position: m.lessons.length } });
        break;
      }
      case "topic":
        find(op.id);
        await tx.lesson.update({ where: { id: op.id }, data: { title: op.title, description: op.description } });
        break;
      case "moveTopic": {
        const { m, k } = find(op.id);
        const list = modules[m].lessons;
        if (k + op.by >= 0 && k + op.by < list.length) [list[k], list[k + op.by]] = [list[k + op.by], list[k]];
        else {
          // Past the edge of its module it goes on into the next one.
          const next = modules[m + op.by];
          if (!next) return [];
          const [lesson] = list.splice(k, 1);
          if (op.by > 0) next.lessons.unshift(lesson);
          else next.lessons.push(lesson);
        }
        break;
      }
      case "dropTopic": {
        const { m, k } = find(op.id);
        modules[m].lessons.splice(k, 1);
        gone = await dropTopics(tx, courseId, [op.id], now);
        break;
      }
    }
    if (op.do.startsWith("move") || op.do.startsWith("drop")) {
      for (const [i, m] of modules.entries()) {
        await tx.module.update({ where: { id: m.id }, data: { position: i } });
        for (const [k, l] of m.lessons.entries()) await tx.lesson.update({ where: { id: l.id }, data: { position: k, moduleId: m.id } });
      }
    }
    if (op.do !== "module" && op.do !== "topic" && op.do !== "addModule") await relayCourse(tx, courseId, now);
    await recordAudit({ actorId, action: "course.outline", entityType: "Course", entityId: courseId, meta: { do: op.do } }, tx);
    return gone;
  }, { timeout: 20_000 });
  // The rows are gone either way; a file that cannot be removed now only wastes a little room.
  await Promise.all(files.map((f) => removeLessonFileData(f).catch((e) => logUnexpected("editOutline files", e))));
}
