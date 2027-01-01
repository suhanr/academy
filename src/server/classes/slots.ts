import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { isWeekly } from "@/lib/schedule";
import { recordAudit } from "@/server/audit";
import { ClassError } from "./errors";
import { pushBack, relay } from "./routine";

// Slots (Batch rows) and their dated classes. No role checks here: the guarded actions do that.

const meetUrl = z.string().trim().max(2048).refine((v) => {
  if (v === "") return true;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
});

const slotSchema = z.object({
  name: z.string().trim().min(1).max(100),
  weekly: z.array(z.number().int()).refine(isWeekly),
  startsOn: z.date(),
  durationMin: z.number().int().min(10).max(480),
  seats: z.number().int().min(1).max(1000),
  meetingUrl: meetUrl,
  open: z.boolean(),
});
export type SlotInput = z.input<typeof slotSchema>;

function readSlot(input: SlotInput) {
  const parsed = slotSchema.safeParse(input);
  if (!parsed.success || Number.isNaN(parsed.data.startsOn.getTime())) throw new ClassError("INVALID_INPUT");
  return { ...parsed.data, weekly: [...new Set(parsed.data.weekly)].sort((a, b) => a - b) };
}

export async function createSlot(courseId: string, input: SlotInput, actorId: string, now: Date = new Date()): Promise<string> {
  const data = readSlot(input);
  return db.$transaction(async (tx) => {
    if (!(await tx.course.findFirst({ where: { id: courseId, kind: "LIVE" }, select: { id: true } }))) throw new ClassError("NOT_FOUND");
    const { id } = await tx.batch.create({ data: { ...data, courseId }, select: { id: true } });
    await relay(tx, id, { retime: true }, now);
    await recordAudit({ actorId, action: "slot.create", entityType: "Batch", entityId: id }, tx);
    return id;
  }, { timeout: 20_000 });
}

/** New weekly times, length or first day lay the coming classes out again; anything else leaves the dates alone. */
export async function updateSlot(id: string, input: SlotInput, actorId: string, now: Date = new Date()): Promise<{ retimed: boolean }> {
  const data = readSlot(input);
  return db.$transaction(async (tx) => {
    await lockSlot(tx, id);
    const old = await tx.batch.findUniqueOrThrow({ where: { id } });
    await tx.batch.update({ where: { id }, data });
    const retimed = old.weekly.join() !== data.weekly.join() || old.startsOn.getTime() !== data.startsOn.getTime() || old.durationMin !== data.durationMin;
    if (retimed) await relay(tx, id, { retime: true }, now);
    await recordAudit({ actorId, action: "slot.update", entityType: "Batch", entityId: id, meta: { retimed } }, tx);
    return { retimed };
  }, { timeout: 20_000 });
}

/** Only a slot nobody ever asked for can go; others are closed. */
export async function deleteSlot(id: string, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    await lockSlot(tx, id);
    const used = (await tx.order.count({ where: { batchId: id } })) + (await tx.enrollment.count({ where: { batchId: id } }));
    if (used > 0) throw new ClassError("HAS_STUDENTS");
    await tx.batch.delete({ where: { id } });
    await recordAudit({ actorId, action: "slot.delete", entityType: "Batch", entityId: id }, tx);
  });
}

/** Seats are counted and given out under this lock. */
export async function lockSlot(tx: Prisma.TransactionClient, id: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Batch" WHERE id = ${id} FOR UPDATE`;
  if (rows.length === 0) throw new ClassError("NOT_FOUND");
}

/** Orders that keep a seat: a payment to be checked, or still inside the time the seat is held. */
export const holdsSeat = (now: Date): Prisma.OrderWhereInput => ({ status: "PENDING", OR: [{ gatewayRef: { not: null } }, { heldUntil: { gt: now } }] });

export async function seatsTaken(tx: Prisma.TransactionClient, batchId: string, now: Date, exceptUser?: string): Promise<number> {
  const not = exceptUser ? { userId: { not: exceptUser } } : {};
  const inside = await tx.enrollment.findMany({ where: { batchId, ...not }, select: { userId: true } });
  // Somebody who is in already and has an order open as well still sits on one seat.
  const waiting = await tx.order.findMany({ where: { batchId, ...not, ...holdsSeat(now) }, distinct: ["userId"], select: { userId: true } });
  const known = new Set(inside.map((e) => e.userId));
  return inside.length + waiting.filter((o) => !known.has(o.userId)).length;
}

export type Slot = {
  id: string; name: string; weekly: number[]; startsOn: Date; durationMin: number; seats: number; meetingUrl: string; open: boolean;
  students: number; taken: number; seatsLeft: number;
  /** The first and last class on the calendar (moved dates included). */
  first: Date | null; last: Date | null; held: number; classes: number;
};

export async function listSlots(courseId: string, { openOnly = false, now = new Date() }: { openOnly?: boolean; now?: Date } = {}): Promise<Slot[]> {
  const rows = await db.batch.findMany({
    where: { courseId, ...(openOnly ? { open: true } : {}) },
    orderBy: [{ startsOn: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    include: {
      meetings: { where: { cancelled: false }, orderBy: { startsAt: "asc" }, select: { startsAt: true, durationMin: true } },
      enrollments: { select: { userId: true } },
      orders: { where: holdsSeat(now), select: { userId: true } },
    },
  });
  return rows.map(({ meetings, enrollments, orders, ...b }) => {
    const taken = new Set([...enrollments, ...orders].map((x) => x.userId)).size;
    return {
      id: b.id, name: b.name, weekly: b.weekly, startsOn: b.startsOn, durationMin: b.durationMin, seats: b.seats, meetingUrl: b.meetingUrl, open: b.open,
      students: enrollments.length, taken, seatsLeft: Math.max(0, b.seats - taken),
      first: meetings[0]?.startsAt ?? null, last: meetings.at(-1)?.startsAt ?? null,
      held: meetings.filter((m) => m.startsAt.getTime() + m.durationMin * 60_000 <= now.getTime()).length, classes: meetings.length,
    };
  });
}

/** What visitors may choose from, without the Meet link. Slots whose last class is over are left out. */
export type PublicSlot = Omit<Slot, "meetingUrl" | "students" | "taken" | "open">;
export async function listOpenSlots(courseId: string, now: Date = new Date()): Promise<PublicSlot[]> {
  const slots = await listSlots(courseId, { openOnly: true, now });
  return slots
    .filter((s) => !s.last || s.last > now)
    .map((s) => ({ id: s.id, name: s.name, weekly: s.weekly, startsOn: s.startsOn, durationMin: s.durationMin, seats: s.seats, seatsLeft: s.seatsLeft, first: s.first, last: s.last, held: s.held, classes: s.classes }));
}

// ---------- One class ----------

async function findMeeting(tx: Prisma.TransactionClient, id: string) {
  const m = await tx.classMeeting.findUnique({ where: { id }, select: { id: true, batchId: true, lessonId: true, title: true, startsAt: true, cancelled: true, lesson: { select: { title: true } } } });
  if (!m) throw new ClassError("NOT_FOUND");
  return m;
}
/** What changed, for the notice to the students. */
export type Change = { batchId: string; title: string; from: Date; to: Date | null };

const momentSchema = z.object({ startsAt: z.date(), durationMin: z.number().int().min(10).max(480) });

/** Another day or time for this one class. */
export async function moveMeeting(id: string, input: z.input<typeof momentSchema>, actorId: string): Promise<Change> {
  const data = momentSchema.safeParse(input);
  if (!data.success || Number.isNaN(data.data.startsAt.getTime())) throw new ClassError("INVALID_INPUT");
  return db.$transaction(async (tx) => {
    const m = await findMeeting(tx, id);
    await tx.classMeeting.update({ where: { id }, data: { ...data.data, cancelled: false } });
    await recordAudit({ actorId, action: "class.move", entityType: "ClassMeeting", entityId: id }, tx);
    return { batchId: m.batchId, title: m.lesson?.title ?? m.title, from: m.startsAt, to: data.data.startsAt };
  });
}

export async function postponeFrom(id: string, actorId: string): Promise<Change> {
  return db.$transaction(async (tx) => {
    const m = await findMeeting(tx, id);
    const moved = await pushBack(tx, id);
    if (!moved) throw new ClassError("INVALID_INPUT");
    await recordAudit({ actorId, action: "class.postpone", entityType: "ClassMeeting", entityId: id }, tx);
    return { batchId: m.batchId, title: m.lesson?.title ?? m.title, from: m.startsAt, to: moved.startsAt };
  }, { timeout: 20_000 });
}

/** The class does not take place and its topic is dropped for this slot; false brings it back. */
export async function setCancelled(id: string, cancelled: boolean, actorId: string): Promise<Change> {
  return db.$transaction(async (tx) => {
    const m = await findMeeting(tx, id);
    await tx.classMeeting.update({ where: { id }, data: { cancelled } });
    await recordAudit({ actorId, action: cancelled ? "class.cancel" : "class.restore", entityType: "ClassMeeting", entityId: id }, tx);
    return { batchId: m.batchId, title: m.lesson?.title ?? m.title, from: m.startsAt, to: cancelled ? null : m.startsAt };
  });
}

const extraSchema = momentSchema.extend({ title: z.string().trim().min(1).max(200) });
/** A class outside the outline: revision, questions. */
export async function addMeeting(batchId: string, input: z.input<typeof extraSchema>, actorId: string): Promise<string> {
  const data = extraSchema.safeParse(input);
  if (!data.success || Number.isNaN(data.data.startsAt.getTime())) throw new ClassError("INVALID_INPUT");
  if (!(await db.batch.findUnique({ where: { id: batchId }, select: { id: true } }))) throw new ClassError("NOT_FOUND");
  const { id } = await db.classMeeting.create({ data: { ...data.data, batchId }, select: { id: true } });
  await recordAudit({ actorId, action: "class.add", entityType: "ClassMeeting", entityId: id });
  return id;
}

/** Extra classes only; a class of the outline is cancelled instead. */
export async function deleteMeeting(id: string, actorId: string): Promise<void> {
  const { count } = await db.classMeeting.deleteMany({ where: { id, lessonId: null } });
  if (count === 0) throw new ClassError("NOT_FOUND");
  await recordAudit({ actorId, action: "class.delete", entityType: "ClassMeeting", entityId: id });
}

export async function saveNote(id: string, note: string, actorId: string): Promise<void> {
  const text = note.trim();
  if (text.length > 10_000) throw new ClassError("INVALID_INPUT");
  const { count } = await db.classMeeting.updateMany({ where: { id }, data: { note: text } });
  if (count === 0) throw new ClassError("NOT_FOUND");
  await recordAudit({ actorId, action: "class.note", entityType: "ClassMeeting", entityId: id });
}

/** The roll call: exactly these students of the slot were there. */
export async function setAttendance(meetingId: string, present: string[], actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const m = await findMeeting(tx, meetingId);
    const students = (await tx.enrollment.findMany({ where: { batchId: m.batchId }, select: { userId: true } })).map((e) => e.userId);
    const there = students.filter((s) => present.includes(s));
    await tx.attendance.deleteMany({ where: { meetingId, userId: { in: students.filter((s) => !there.includes(s)) } } });
    await tx.attendance.createMany({ data: there.map((userId) => ({ meetingId, userId })), skipDuplicates: true });
    await recordAudit({ actorId, action: "class.attendance", entityType: "ClassMeeting", entityId: meetingId, meta: { present: there.length } }, tx);
  });
}
