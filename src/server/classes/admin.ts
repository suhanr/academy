import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toAsciiDigits } from "@/lib/phone";
import { getPayTo } from "@/server/settings/pay-to";
import { getPublicSite } from "@/server/site/mode";
import { getLiveCourse } from "./course";
import { listSlots } from "./slots";
import { endOf, phaseOf, topicNumbers, type Phase } from "./student";

// What the admin pages of the live site read. No role checks here: the pages guard themselves.

export type AdminMeeting = { id: string; title: string; number: number | null; startsAt: Date; durationMin: number; cancelled: boolean; extra: boolean; phase: Phase; slotId: string; slotName: string; hasLink: boolean; note: boolean; present: number };

const select = {
  id: true, title: true, startsAt: true, durationMin: true, cancelled: true, lessonId: true, note: true,
  lesson: { select: { title: true, module: { select: { courseId: true } } } },
  batch: { select: { id: true, name: true, meetingUrl: true, courseId: true } },
  _count: { select: { attendances: true } },
} satisfies Prisma.ClassMeetingSelect;

const toRow = (now: Date, numbers: Map<string, number>) => ({ lesson, batch, lessonId, note, _count, ...m }: Prisma.ClassMeetingGetPayload<{ select: typeof select }>): AdminMeeting => ({
  ...m, title: lesson?.title ?? m.title, number: lessonId ? (numbers.get(lessonId) ?? null) : null, extra: lessonId === null, phase: phaseOf(m, now),
  slotId: batch.id, slotName: batch.name, hasLink: batch.meetingUrl !== "", note: note !== "", present: _count.attendances,
});

/** The classes of every slot that are on now or come next. */
export async function listComingMeetings(courseId: string, limit = 6, now: Date = new Date()): Promise<AdminMeeting[]> {
  const rows = await db.classMeeting.findMany({
    // A class may have begun hours ago: the longest allowed one lasts eight.
    where: { batch: { courseId }, cancelled: false, startsAt: { gt: new Date(now.getTime() - 9 * 60 * 60_000) } },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take: limit + 10,
    select,
  });
  const numbers = await topicNumbers(courseId);
  return rows.filter((m) => endOf(m) > now.getTime()).slice(0, limit).map(toRow(now, numbers));
}

export async function getSlotForAdmin(id: string, now: Date = new Date()) {
  const batch = await db.batch.findUnique({
    where: { id },
    include: {
      meetings: { orderBy: [{ startsAt: "asc" }, { id: "asc" }], select },
      enrollments: { orderBy: { createdAt: "asc" }, select: { createdAt: true, user: { select: { id: true, name: true, email: true, phone: true } } } },
      _count: { select: { orders: true } },
    },
  });
  if (!batch) return null;
  const { meetings, enrollments, _count, ...slot } = batch;
  const numbers = await topicNumbers(batch.courseId);
  return { slot, meetings: meetings.map(toRow(now, numbers)), students: enrollments.map((e) => ({ ...e.user, joinedAt: e.createdAt })), unused: enrollments.length === 0 && _count.orders === 0 };
}

export async function getClassForAdmin(id: string, now: Date = new Date()) {
  const m = await db.classMeeting.findUnique({
    where: { id },
    select: { ...select, attendances: { select: { userId: true } }, batch: { select: { ...select.batch.select, enrollments: { orderBy: { user: { name: "asc" } }, select: { user: { select: { id: true, name: true, phone: true } } } } } } },
  });
  if (!m) return null;
  const there = new Set(m.attendances.map((a) => a.userId));
  return {
    meeting: toRow(now, await topicNumbers(m.batch.courseId))(m),
    note: m.note,
    students: m.batch.enrollments.map(({ user }) => ({ ...user, present: there.has(user.id) })),
  };
}

export type Learner = { id: string; name: string; email: string; phone: string | null; slotId: string; slotName: string; joinedAt: Date; present: number; held: number };
export const LEARNERS_PER_PAGE = 25;

/** The students of the live course, newest first. */
export async function listLearners(courseId: string, { q = "", slotId, page = 1, size = LEARNERS_PER_PAGE }: { q?: string; slotId?: string; page?: number; size?: number } = {}, now: Date = new Date()): Promise<{ rows: Learner[]; total: number }> {
  const text = q.trim();
  const digits = toAsciiDigits(text).replace(/\D/g, "");
  const like = { contains: text, mode: "insensitive" } as const;
  const where: Prisma.EnrollmentWhereInput = {
    courseId,
    batchId: slotId ?? { not: null },
    ...(text ? { user: { OR: [{ name: like }, { email: like }, ...(digits.length >= 3 ? [{ phone: { contains: digits.replace(/^0/, "") } }] : [])] } } : {}),
  };
  const [rows, total] = await Promise.all([
    db.enrollment.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * size, take: size,
      select: {
        createdAt: true,
        user: { select: { id: true, name: true, email: true, phone: true, attendances: { select: { meetingId: true } } } },
        batch: { select: { id: true, name: true, meetings: { where: { cancelled: false, startsAt: { lt: now } }, select: { id: true, startsAt: true, durationMin: true } } } },
      },
    }),
    db.enrollment.count({ where }),
  ]);
  return {
    rows: rows.map(({ user: { attendances, ...user }, batch, createdAt }) => {
      const there = new Set(attendances.map((a) => a.meetingId));
      // The same count the student sees: classes from before they joined are left out.
      const held = batch!.meetings.filter((m) => endOf(m) <= now.getTime() && (there.has(m.id) || m.startsAt >= createdAt));
      return { ...user, slotId: batch!.id, slotName: batch!.name, joinedAt: createdAt, present: held.filter((m) => there.has(m.id)).length, held: held.length };
    }),
    total,
  };
}

export const getLearnerSeat = (userId: string) =>
  db.enrollment.findFirst({
    where: { userId, batchId: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { courseId: true, batchId: true, createdAt: true, user: { select: { phone: true, occupation: true, district: true } }, batch: { select: { name: true, weekly: true } } },
  });

export const SETUP_STEPS = ["course", "slot", "link", "pay", "publish", "switch"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** What is done of the things that must be there before the first student can be admitted. */
export async function getSetup(): Promise<Record<SetupStep, boolean>> {
  const course = await getLiveCourse();
  const [slots, payTo, site] = await Promise.all([course ? listSlots(course.id, { openOnly: true }) : [], getPayTo(), getPublicSite()]);
  return {
    course: course !== null,
    slot: slots.length > 0,
    link: slots.length > 0 && slots.every((s) => s.meetingUrl !== ""),
    pay: course?.priceBdt === 0 || Boolean(payTo.bkash || payTo.nagad),
    publish: course?.status === "PUBLISHED",
    switch: site === "live",
  };
}
