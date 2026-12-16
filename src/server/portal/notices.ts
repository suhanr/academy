import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";

export const NOTICE_KINDS = ["GENERAL", "LIVE", "UPDATE"] as const;
export type NoticeKindValue = (typeof NOTICE_KINDS)[number];

export type NoticeRow = {
  id: string;
  title: string;
  body: string;
  kind: NoticeKindValue;
  publishedAt: Date;
  courseTitle: string | null;
};

const noticeSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(3000),
  kind: z.enum(NOTICE_KINDS),
  courseId: z.string().max(100).nullable(),
});
export type NoticeInput = z.input<typeof noticeSchema>;

/** Notices a student sees: the site-wide ones and those of the courses they are enrolled in. */
export async function listNoticesForStudent(userId: string, limit = 10): Promise<NoticeRow[]> {
  const rows = await db.notice.findMany({
    where: { OR: [{ courseId: null }, { course: { enrollments: { some: { userId } } } }] },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: limit,
    select: { id: true, title: true, body: true, kind: true, publishedAt: true, course: { select: { title: true } } },
  });
  return rows.map(({ course, ...r }) => ({ ...r, courseTitle: course?.title ?? null }));
}

export async function listNoticesForAdmin(limit = 100): Promise<NoticeRow[]> {
  const rows = await db.notice.findMany({
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: limit,
    select: { id: true, title: true, body: true, kind: true, publishedAt: true, course: { select: { title: true } } },
  });
  return rows.map(({ course, ...r }) => ({ ...r, courseTitle: course?.title ?? null }));
}

export async function createNotice(input: NoticeInput, actorId: string): Promise<string> {
  const data = noticeSchema.parse(input);
  if (data.courseId) await db.course.findUniqueOrThrow({ where: { id: data.courseId }, select: { id: true } });
  const notice = await db.notice.create({ data });
  await recordAudit({ actorId, action: "notice.create", entityType: "Notice", entityId: notice.id });
  return notice.id;
}

export async function deleteNotice(id: string, actorId: string): Promise<void> {
  const { count } = await db.notice.deleteMany({ where: { id } });
  if (count > 0) await recordAudit({ actorId, action: "notice.delete", entityType: "Notice", entityId: id });
}
