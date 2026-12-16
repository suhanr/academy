import { db } from "@/lib/db";

/** Bangladesh has no daylight saving: local time is always UTC+6. */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
/** One heartbeat from an open lesson page adds this much time. */
export const HEARTBEAT_SEC = 60;
/** Heartbeats closer together than this are ignored, so extra tabs or scripted calls cannot inflate the count. */
const MIN_GAP_MS = 45 * 1000;
/** A day never records more than this. */
const DAY_CAP_SEC = 16 * 60 * 60;

/** The calendar day in Dhaka that `at` falls on, as a UTC-midnight Date (what a @db.Date column stores). */
export function dhakaDay(at: Date): Date {
  const local = new Date(at.getTime() + DHAKA_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

function addDays(day: Date, n: number): Date {
  return new Date(day.getTime() + n * 86_400_000);
}

/**
 * Adds one heartbeat of study time for today. Callers check lesson access first. Returns false when
 * the heartbeat was ignored (too soon after the last one, or the day is full).
 */
export async function recordStudyTime(userId: string, now: Date = new Date()): Promise<boolean> {
  const day = dhakaDay(now);
  const existing = await db.learningDay.findUnique({ where: { userId_day: { userId, day } } });
  if (!existing) {
    await db.learningDay.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, seconds: HEARTBEAT_SEC },
      update: {},
    });
    return true;
  }
  if (now.getTime() - existing.updatedAt.getTime() < MIN_GAP_MS || existing.seconds >= DAY_CAP_SEC) return false;
  // Conditional update: two racing heartbeats cannot both pass the gap check.
  const updated = await db.learningDay.updateMany({
    where: { id: existing.id, updatedAt: existing.updatedAt },
    data: { seconds: { increment: HEARTBEAT_SEC } },
  });
  return updated.count === 1;
}

export type DayTotal = { day: Date; seconds: number };

/** The last seven Dhaka days, oldest first, including today; days without study have 0. */
export async function lastSevenDays(userId: string, now: Date = new Date()): Promise<DayTotal[]> {
  const today = dhakaDay(now);
  const from = addDays(today, -6);
  const rows = await db.learningDay.findMany({ where: { userId, day: { gte: from, lte: today } }, select: { day: true, seconds: true } });
  const byDay = new Map(rows.map((r) => [r.day.getTime(), r.seconds]));
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(from, i);
    return { day, seconds: byDay.get(day.getTime()) ?? 0 };
  });
}

/**
 * Consecutive study days ending today, or ending yesterday when today has no study yet (so the
 * streak does not read 0 every morning).
 */
export async function learningStreak(userId: string, now: Date = new Date()): Promise<number> {
  const today = dhakaDay(now);
  const rows = await db.learningDay.findMany({
    where: { userId, seconds: { gt: 0 }, day: { gte: addDays(today, -400), lte: today } },
    select: { day: true },
    orderBy: { day: "desc" },
  });
  const days = new Set(rows.map((r) => r.day.getTime()));
  let cursor = days.has(today.getTime()) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor.getTime())) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
