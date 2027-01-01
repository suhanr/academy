import { db } from "@/lib/db";
import { metaObject } from "./alerts";

export const CHANGES_PER_PAGE = 20;

/** Actions with a sentence of their own: `security.audit.<action>`. Any other is shown by its plain name. */
export const AUDIT_ACTIONS = [
  "course.create", "course.update", "course.publish", "course.unpublish", "course.duplicate", "course.delete",
  "module.add", "module.rename", "module.reorder", "module.delete",
  "lesson.add", "lesson.update", "lesson.reorder", "lesson.clear", "lesson.delete", "lesson.previewOn", "lesson.previewOff",
  "video.begin", "video.queue", "video.delete", "video.retry",
  "quiz.save", "quiz.delete", "practice.save", "flashcards.save",
  "file.add", "file.rename", "file.delete",
  "question.answer", "question.answerEdit",
  "live.create", "live.update", "live.cancel",
  "media.create", "media.replace", "media.update", "media.delete",
  "coupon.create", "coupon.enable", "coupon.disable", "coupon.delete",
  "order.paid", "order.cancel", "enrollment.manual", "student.password",
  "notice.create", "notice.delete",
  "assignment.create", "assignment.delete", "submission.grade",
  "report.resolve", "report.delete", "courseRequest.status", "courseRequest.delete",
  "settings.contact", "admin.create", "twoStep.on", "twoStep.off", "twoStep.codes",
  "site.switch", "course.outline",
  "slot.create", "slot.update", "slot.delete",
  "class.move", "class.postpone", "class.cancel", "class.restore", "class.add", "class.delete", "class.note", "class.attendance",
  "order.reject", "learner.move", "learner.remove", "settings.payment",
  "backup.password", "backup.start", "backup.download",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export const isAuditAction = (action: string): action is AuditAction => (AUDIT_ACTIONS as readonly string[]).includes(action);

export type Change = {
  id: string;
  at: Date;
  /** Null: done on the server, not by a signed-in person. */
  who: string | null;
  action: string;
  /** What it was done to, as it is called today; null when it is gone or has no name. */
  what: string | null;
  /** The course it belongs to, when that is not `what` itself. */
  course: string | null;
  amountBdt: number | null;
  /** Names of the changed fields, for course.update and lesson.update. */
  fields: string[];
};

type Named = { what: string; course?: string };
type Lookup = (ids: string[]) => Promise<[string, Named][]>;

// One query per kind of thing on the page, however many rows mention it.
const LOOKUPS: Record<string, Lookup> = {
  Course: async (ids) => (await db.course.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } })).map((r) => [r.id, { what: r.title }]),
  User: async (ids) => (await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((r) => [r.id, { what: r.name }]),
  Module: async (ids) =>
    (await db.module.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, course: { select: { title: true } } } })).map((r) => [r.id, { what: r.title, course: r.course.title }]),
  Lesson: async (ids) =>
    (await db.lesson.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, module: { select: { course: { select: { title: true } } } } } })).map((r) => [
      r.id,
      { what: r.title, course: r.module.course.title },
    ]),
  LessonReport: async (ids) =>
    (await db.lessonReport.findMany({ where: { id: { in: ids } }, select: { id: true, lesson: { select: { title: true, module: { select: { course: { select: { title: true } } } } } } } })).map((r) => [
      r.id,
      { what: r.lesson.title, course: r.lesson.module.course.title },
    ]),
  LiveSession: async (ids) =>
    (await db.liveSession.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, course: { select: { title: true } } } })).map((r) => [r.id, { what: r.title, course: r.course.title }]),
  Batch: async (ids) => (await db.batch.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((r) => [r.id, { what: r.name }]),
  ClassMeeting: async (ids) =>
    (await db.classMeeting.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, lesson: { select: { title: true } }, batch: { select: { name: true } } } })).map((r) => [
      r.id,
      { what: r.lesson?.title ?? r.title, course: r.batch.name },
    ]),
  Assignment: async (ids) =>
    (await db.assignment.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, course: { select: { title: true } } } })).map((r) => [r.id, { what: r.title, course: r.course.title }]),
  AssignmentSubmission: async (ids) =>
    (await db.assignmentSubmission.findMany({ where: { id: { in: ids } }, select: { id: true, user: { select: { name: true } }, assignment: { select: { course: { select: { title: true } } } } } })).map((r) => [
      r.id,
      { what: r.user.name, course: r.assignment.course.title },
    ]),
  LessonQuestion: async (ids) =>
    (
      await db.lessonQuestion.findMany({
        where: { id: { in: ids } },
        select: { id: true, user: { select: { name: true } }, lesson: { select: { module: { select: { course: { select: { title: true } } } } } } },
      })
    ).map((r) => [r.id, { what: r.user.name, course: r.lesson.module.course.title }]),
  Media: async (ids) => (await db.media.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } })).map((r) => [r.id, { what: r.title }]),
  Notice: async (ids) => (await db.notice.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } })).map((r) => [r.id, { what: r.title }]),
  Coupon: async (ids) => (await db.coupon.findMany({ where: { id: { in: ids } }, select: { id: true, code: true } })).map((r) => [r.id, { what: r.code }]),
  CourseRequest: async (ids) => (await db.courseRequest.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } })).map((r) => [r.id, { what: r.title }]),
};

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/** One page of the change log, newest first, with names in place of ids. A page past the end gives the last one. */
export async function listChanges(page: number): Promise<{ changes: Change[]; page: number; pages: number }> {
  const pages = Math.max(1, Math.ceil((await db.auditLog.count()) / CHANGES_PER_PAGE));
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
  const rows = (
    await db.auditLog.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (current - 1) * CHANGES_PER_PAGE,
      take: CHANGES_PER_PAGE,
      select: { id: true, actorId: true, action: true, entityType: true, entityId: true, meta: true, createdAt: true },
    })
  ).map((r) => ({ ...r, meta: metaObject(r.meta) }));

  const wanted = new Map<string, Set<string>>();
  const want = (type: string, id: string | null) => {
    if (id && Object.hasOwn(LOOKUPS, type)) wanted.set(type, (wanted.get(type) ?? new Set()).add(id));
  };
  for (const r of rows) {
    want(r.entityType, r.entityId);
    want("User", r.actorId);
    want("User", text(r.meta.userId));
    want("Course", text(r.meta.courseId));
  }
  const found = new Map<string, Named>();
  await Promise.all([...wanted].map(async ([type, ids]) => (await LOOKUPS[type]([...ids])).forEach(([id, named]) => found.set(`${type}:${id}`, named))));
  const name = (type: string, id: string | null) => (id ? (found.get(`${type}:${id}`) ?? null) : null);

  const changes = rows.map((r): Change => {
    const thing = name(r.entityType, r.entityId);
    return {
      id: r.id,
      at: r.createdAt,
      who: name("User", r.actorId)?.what ?? null,
      action: r.action,
      // An order or an enrolment is known by its student; a deleted course or coupon by what the log kept.
      what: thing?.what ?? name("User", text(r.meta.userId))?.what ?? text(r.meta.slug) ?? text(r.meta.code),
      course: r.entityType === "Course" ? null : (thing?.course ?? name("Course", text(r.meta.courseId))?.what ?? null),
      amountBdt: typeof r.meta.amountBdt === "number" ? r.meta.amountBdt : null,
      fields: Array.isArray(r.meta.fields) ? r.meta.fields.filter((f) => typeof f === "string") : [],
    };
  });
  return { changes, page: current, pages };
}
