import type { Prisma } from "@prisma/client";
import { classTimes } from "@/lib/schedule";

// Lays the topics of the course over the weekly times of a slot. Everything that has been held (or was
// cancelled) stays as it is; what is still to come follows the outline.

type Tx = Prisma.TransactionClient;
const byTime = [{ startsAt: "asc" }, { id: "asc" }] as const;

/** Topics still to be taught in this slot, in the order of the outline, get the coming dates. `without`: topics about to be deleted; the ones after them move up. */
export async function relay(tx: Tx, batchId: string, { retime, without = [] }: { retime: boolean; without?: string[] }, now: Date): Promise<void> {
  const batch = await tx.batch.findUniqueOrThrow({
    where: { id: batchId },
    select: { courseId: true, weekly: true, startsOn: true, durationMin: true, meetings: { where: { lessonId: { not: null } }, orderBy: [...byTime], select: { id: true, lessonId: true, startsAt: true, cancelled: true } } },
  });
  const settled = batch.meetings.filter((m) => m.cancelled || m.startsAt.getTime() <= now.getTime());
  const coming = batch.meetings.filter((m) => !settled.includes(m));
  const covered = new Set(settled.map((m) => m.lessonId));
  const topics = await tx.lesson.findMany({
    where: { module: { courseId: batch.courseId } },
    orderBy: [{ module: { position: "asc" } }, { moduleId: "asc" }, { position: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  const todo = topics.filter((l) => !covered.has(l.id) && !without.includes(l.id));

  // Dates moved by hand are kept unless the weekly times themselves have changed.
  const kept = retime ? [] : coming.map((m) => m.startsAt).slice(0, todo.length);
  const lastHeld = settled.at(-1)?.startsAt;
  const after = [kept.at(-1), lastHeld, now].filter((d): d is Date => d !== undefined).reduce((a, b) => (a > b ? a : b));
  const times = [...kept, ...classTimes(batch.weekly, batch.startsOn, todo.length - kept.length, after)];

  for (const [i, topic] of todo.entries()) {
    const known = coming.find((m) => m.lessonId === topic.id);
    const data = { startsAt: times[i], ...(retime || !known ? { durationMin: batch.durationMin } : {}) };
    if (!known) await tx.classMeeting.create({ data: { batchId, lessonId: topic.id, startsAt: times[i], durationMin: batch.durationMin } });
    else if (retime || known.startsAt.getTime() !== times[i].getTime()) await tx.classMeeting.update({ where: { id: known.id }, data });
  }
  if (without.length > 0) await tx.classMeeting.deleteMany({ where: { id: { in: coming.filter((m) => without.includes(m.lessonId!)).map((m) => m.id) } } });
}

/** After the outline changed: every slot that still has classes to come. A finished slot is left alone. */
export async function relayCourse(tx: Tx, courseId: string, now: Date, without: string[] = []): Promise<void> {
  const batches = await tx.batch.findMany({ where: { courseId }, orderBy: { id: "asc" }, select: { id: true, open: true, _count: { select: { meetings: { where: { startsAt: { gt: now } } } } } } });
  for (const b of batches) if (b.open || b._count.meetings > 0) await relay(tx, b.id, { retime: false, without }, now);
}

/** "No class on this day": this topic and all after it move one class date on. Returns its new time. */
export async function pushBack(tx: Tx, meetingId: string): Promise<{ batchId: string; startsAt: Date } | null> {
  const from = await tx.classMeeting.findUnique({ where: { id: meetingId }, select: { batchId: true, startsAt: true, lessonId: true, cancelled: true, batch: { select: { weekly: true, startsOn: true } } } });
  if (!from || !from.lessonId || from.cancelled) return null;
  const line = await tx.classMeeting.findMany({ where: { batchId: from.batchId, lessonId: { not: null }, cancelled: false, startsAt: { gte: from.startsAt } }, orderBy: [...byTime], select: { id: true, startsAt: true } });
  const extra = classTimes(from.batch.weekly, from.batch.startsOn, 1, line.at(-1)!.startsAt);
  const times = [...line.slice(1).map((m) => m.startsAt), ...extra];
  const start = line.findIndex((m) => m.id === meetingId);
  for (let i = start; i < line.length; i++) await tx.classMeeting.update({ where: { id: line[i].id }, data: { startsAt: times[i] } });
  return { batchId: from.batchId, startsAt: times[start] };
}
