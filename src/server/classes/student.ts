import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Viewer } from "@/server/learning/access";
import { ClassError } from "./errors";

/** The door of a class opens this long before it starts, and closes this long after its end. */
export const OPENS_MS = 15 * 60_000;
export const CLOSES_MS = 30 * 60_000;

export type Phase = "coming" | "open" | "over";
type Timed = { startsAt: Date; durationMin: number };
export const endOf = (m: Timed): number => m.startsAt.getTime() + m.durationMin * 60_000;
export function phaseOf(m: Timed, now: Date): Phase {
  const at = now.getTime();
  if (at < m.startsAt.getTime() - OPENS_MS) return "coming";
  return at <= endOf(m) + CLOSES_MS ? "open" : "over";
}

export type Meeting = {
  id: string; key: string; title: string; description: string; number: number | null; module: string | null; startsAt: Date; durationMin: number;
  note: string; cancelled: boolean; phase: Phase; attended: boolean; lessonId: string | null; fileCount: number;
};
export type PortalOrder = {
  id: string; amountBdt: number; discountBdt: number; couponCode: string | null; trx: string | null; method: string | null; from: string | null;
  submittedAt: Date | null; rejectedAt: Date | null; heldUntil: Date | null; slotId: string; slotName: string; weekly: number[]; first: Date | null;
};
export type Portal = {
  /** The seat: null until the owner has confirmed the payment. */
  slot: { id: string; name: string; weekly: number[]; courseId: string; courseTitle: string; joinedAt: Date; hasLink: boolean } | null;
  meetings: Meeting[];
  /** The class that is open now, or the next one. */
  next: Meeting | null;
  attendance: { present: number; held: number };
  order: PortalOrder | null;
};

const meetingSelect = (userId: string) => ({
  id: true, title: true, startsAt: true, durationMin: true, note: true, cancelled: true, lessonId: true,
  lesson: { select: { key: true, title: true, description: true, module: { select: { title: true } }, _count: { select: { files: true } } } },
  attendances: { where: { userId }, select: { id: true } },
}) satisfies Prisma.ClassMeetingSelect;

/** The number of each class is its place in the outline, so it stays the same when dates move. */
export async function topicNumbers(courseId: string): Promise<Map<string, number>> {
  const rows = await db.lesson.findMany({
    where: { module: { courseId } },
    orderBy: [{ module: { position: "asc" } }, { moduleId: "asc" }, { position: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return new Map(rows.map((r, i) => [r.id, i + 1]));
}

/** Everything the student portal stands on, for one person. */
export async function getPortal(userId: string, now: Date = new Date()): Promise<Portal> {
  const [seat, order] = await Promise.all([
    db.enrollment.findFirst({
      where: { userId, batchId: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, batch: { select: { id: true, name: true, weekly: true, meetingUrl: true, courseId: true, course: { select: { title: true } }, meetings: { orderBy: [{ startsAt: "asc" }, { id: "asc" }], select: meetingSelect(userId) } } } },
    }),
    db.order.findFirst({
      where: { userId, status: "PENDING", batchId: { not: null } },
      orderBy: { createdAt: "desc" },
      include: { coupon: { select: { code: true } }, batch: { select: { id: true, name: true, weekly: true, meetings: { where: { cancelled: false, startsAt: { gt: now } }, orderBy: { startsAt: "asc" }, take: 1, select: { startsAt: true } } } } },
    }),
  ]);
  const waiting: PortalOrder | null = order && !seat
    ? {
        id: order.id, amountBdt: order.amountBdt, discountBdt: order.discountBdt, couponCode: order.coupon?.code ?? null, trx: order.gatewayRef, method: order.payMethod, from: order.payFrom,
        submittedAt: order.submittedAt, rejectedAt: order.rejectedAt, heldUntil: order.heldUntil, slotId: order.batch!.id, slotName: order.batch!.name, weekly: order.batch!.weekly, first: order.batch!.meetings[0]?.startsAt ?? null,
      }
    : null;
  if (!seat?.batch) return { slot: null, meetings: [], next: null, attendance: { present: 0, held: 0 }, order: waiting };

  const { batch } = seat;
  const numbers = await topicNumbers(batch.courseId);
  const meetings: Meeting[] = batch.meetings.map(({ lesson, attendances, ...m }) => ({
    ...m,
    key: lesson?.key ?? "",
    title: lesson?.title ?? m.title,
    description: lesson?.description ?? "",
    module: lesson?.module.title ?? null,
    number: m.lessonId ? (numbers.get(m.lessonId) ?? null) : null,
    fileCount: lesson?._count.files ?? 0,
    phase: phaseOf(m, now),
    attended: attendances.length > 0,
  }));
  const real = meetings.filter((m) => !m.cancelled);
  // Classes from before somebody joined are not held against them.
  const held = real.filter((m) => endOf(m) <= now.getTime() && (m.attended || m.startsAt >= seat.createdAt));
  return {
    slot: { id: batch.id, name: batch.name, weekly: batch.weekly, courseId: batch.courseId, courseTitle: batch.course.title, joinedAt: seat.createdAt, hasLink: batch.meetingUrl !== "" },
    meetings,
    next: real.find((m) => m.phase !== "over") ?? null,
    attendance: { present: held.filter((m) => m.attended).length, held: held.length },
    order: null,
  };
}

export type ClassFile = { id: string; title: string; fileName: string; sizeBytes: number };
export type ClassTask = { id: string; title: string; dueAt: Date | null; status: "open" | "SUBMITTED" | "GRADED" };

/** One class of the student's own slot, with its files and homework. Null for anything else. */
export async function getClass(userId: string, meetingId: string, now: Date = new Date()): Promise<{ meeting: Meeting; files: ClassFile[]; tasks: ClassTask[]; before: Meeting | null; after: Meeting | null } | null> {
  const { meetings, slot } = await getPortal(userId, now);
  const i = meetings.findIndex((m) => m.id === meetingId);
  if (i < 0 || !slot) return null;
  const meeting = meetings[i];
  const [files, tasks] = meeting.lessonId
    ? await Promise.all([
        db.lessonFile.findMany({ where: { lessonId: meeting.lessonId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, title: true, fileName: true, sizeBytes: true } }),
        db.assignment.findMany({
          where: { lessonId: meeting.lessonId, OR: [{ batchId: null }, { batchId: slot.id }] },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, title: true, dueAt: true, submissions: { where: { userId }, select: { status: true } } },
        }),
      ])
    : [[], []];
  return { meeting, files, tasks: tasks.map(({ submissions, ...a }) => ({ ...a, status: submissions[0]?.status ?? ("open" as const) })), before: meetings[i - 1] ?? null, after: meetings[i + 1] ?? null };
}

export type JoinResult = { url: string } | { refused: "early" | "over" | "cancelled" | "noLink" };

/**
 * Through the door: the Meet link of the slot, for somebody who sits in it, while the class is open.
 * Going in marks the student present. The owner gets in at any time and is not counted.
 */
export async function joinClass(viewer: Viewer, meetingId: string, now: Date = new Date()): Promise<JoinResult> {
  const m = await db.classMeeting.findUnique({ where: { id: meetingId }, select: { batchId: true, startsAt: true, durationMin: true, cancelled: true, batch: { select: { meetingUrl: true } } } });
  if (!m) throw new ClassError("NOT_FOUND");
  const admin = viewer.role === "ADMIN";
  if (!admin) {
    const seat = await db.enrollment.findFirst({ where: { userId: viewer.id, batchId: m.batchId }, select: { id: true } });
    if (!seat) throw new ClassError("NOT_FOUND");
    if (m.cancelled) return { refused: "cancelled" };
    const phase = phaseOf(m, now);
    if (phase !== "open") return { refused: phase === "coming" ? "early" : "over" };
  }
  if (!m.batch.meetingUrl) return { refused: "noLink" };
  if (!admin) await db.attendance.createMany({ data: [{ meetingId, userId: viewer.id }], skipDuplicates: true });
  return { url: m.batch.meetingUrl };
}
