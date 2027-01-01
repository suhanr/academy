import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { ownSlot } from "@/server/classes/scope";

export const NOTICE_KINDS = ["GENERAL", "LIVE", "UPDATE"] as const;
export type NoticeKindValue = (typeof NOTICE_KINDS)[number];

export type NoticeRow = {
  id: string;
  title: string;
  body: string;
  kind: NoticeKindValue;
  publishedAt: Date;
  courseTitle: string | null;
  slotName: string | null;
  /** Emails of this notice: how many went out, and how many there are. */
  mails: { sent: number; total: number };
};

const noticeSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(3000),
  kind: z.enum(NOTICE_KINDS),
  courseId: z.string().max(100).nullable(),
  /** Only the students of this slot of the course. */
  batchId: z.string().max(100).nullable().default(null),
});
export type NoticeInput = z.input<typeof noticeSchema>;

const select = {
  id: true, title: true, body: true, kind: true, publishedAt: true,
  course: { select: { title: true } },
  batch: { select: { name: true } },
  mails: { select: { sentAt: true } },
} satisfies Prisma.NoticeSelect;
const toRow = ({ course, batch, mails, ...r }: Prisma.NoticeGetPayload<{ select: typeof select }>): NoticeRow => ({
  ...r, courseTitle: course?.title ?? null, slotName: batch?.name ?? null, mails: { sent: mails.filter((m) => m.sentAt).length, total: mails.length },
});

/** Notices a student sees: the site-wide ones and those of their courses and their slot. With `courseId` only those of that course. */
export async function listNoticesForStudent(userId: string, limit = 10, courseId?: string): Promise<NoticeRow[]> {
  const rows = await db.notice.findMany({
    where: courseId ? { courseId, ...ownSlot(userId) } : { OR: [{ courseId: null }, ownSlot(userId)] },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: limit,
    select: { ...select, mails: { where: { userId }, select: { sentAt: true } } },
  });
  return rows.map(toRow);
}

export async function listNoticesForAdmin(kind: "VIDEO" | "LIVE" = "VIDEO", limit = 100): Promise<NoticeRow[]> {
  const rows = await db.notice.findMany({
    where: kind === "LIVE" ? { course: { kind } } : { OR: [{ courseId: null }, { course: { kind } }] },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: limit,
    select,
  });
  return rows.map(toRow);
}

export async function createNotice(input: NoticeInput, actorId: string): Promise<string> {
  const data = noticeSchema.parse(input);
  if (data.batchId) await db.batch.findFirstOrThrow({ where: { id: data.batchId, courseId: data.courseId ?? "" }, select: { id: true } });
  else if (data.courseId) await db.course.findUniqueOrThrow({ where: { id: data.courseId }, select: { id: true } });
  const notice = await db.notice.create({ data });
  await recordAudit({ actorId, action: "notice.create", entityType: "Notice", entityId: notice.id });
  return notice.id;
}

export async function deleteNotice(id: string, actorId: string): Promise<void> {
  const { count } = await db.notice.deleteMany({ where: { id } });
  if (count > 0) await recordAudit({ actorId, action: "notice.delete", entityType: "Notice", entityId: id });
}
