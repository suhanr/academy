import type { Lang } from "@/lib/i18n";
import { formatClock } from "@/lib/format";

// A weekly class time is one number: day * 1440 + minute of the day, day 0 = Sunday, on the clock
// of Bangladesh (UTC+6 all year). Pure functions, so the admin's form and the server agree.

export const DAY_MIN = 1440;
const DAY_MS = 86_400_000;
const DHAKA_MS = 6 * 60 * 60 * 1000;
/** The week as people here count it: Saturday first. */
export const WEEK = [6, 0, 1, 2, 3, 4, 5] as const;

export const weeklyTime = (day: number, hour: number, minute: number): number => day * DAY_MIN + hour * 60 + minute;
export const isWeekly = (weekly: readonly number[]): boolean => weekly.length > 0 && weekly.length <= 14 && weekly.every((w) => Number.isInteger(w) && w >= 0 && w < 7 * DAY_MIN);

/** UTC midnight of the calendar day in Dhaka. */
const dayOf = (at: Date): number => Math.floor((at.getTime() + DHAKA_MS) / DAY_MS) * DAY_MS;

/**
 * The next `count` class times on or after the calendar day `from` (a date column: UTC midnight),
 * and later than `after` when it is given.
 */
export function classTimes(weekly: readonly number[], from: Date, count: number, after?: Date): Date[] {
  if (!isWeekly(weekly) || count <= 0) return [];
  const sorted = [...new Set(weekly)].sort((a, b) => a - b);
  let day = Math.floor(from.getTime() / DAY_MS) * DAY_MS;
  if (after) day = Math.max(day, dayOf(after));
  const out: Date[] = [];
  for (; out.length < count; day += DAY_MS) {
    const weekday = new Date(day).getUTCDay();
    for (const w of sorted) {
      if (Math.floor(w / DAY_MIN) !== weekday) continue;
      const at = new Date(day + (w % DAY_MIN) * 60_000 - DHAKA_MS);
      if (after && at.getTime() <= after.getTime()) continue;
      if (out.length < count) out.push(at);
    }
  }
  return out;
}

/** Any Sunday: only its weekday matters. */
const SUNDAY = Date.UTC(2023, 0, 1);

export function dayName(day: number, lang: Lang, style: "long" | "short" = "long"): string {
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-US", { weekday: style, timeZone: "UTC" }).format(new Date(SUNDAY + day * DAY_MS));
}

export const clockOf = (weekly: number, lang: Lang): string => formatClock(new Date(SUNDAY + (weekly % DAY_MIN) * 60_000 - DHAKA_MS), lang);

/** Saturday first, then by time. */
export const inWeekOrder = (weekly: readonly number[]): number[] =>
  [...weekly].sort((a, b) => WEEK.indexOf(Math.floor(a / DAY_MIN) as 0) - WEEK.indexOf(Math.floor(b / DAY_MIN) as 0) || a - b);

/** "শনিবার ও মঙ্গলবার, রাত ৯টা", or each day with its own time when they differ. */
export function describeWeekly(weekly: readonly number[], lang: Lang): string {
  const times = inWeekOrder(weekly);
  const join = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} ${lang === "bn" ? "ও" : "and"} ${parts.at(-1)}`);
  const same = new Set(times.map((w) => w % DAY_MIN)).size === 1;
  if (same) return `${join(times.map((w) => dayName(Math.floor(w / DAY_MIN), lang)))}, ${clockOf(times[0], lang)}`;
  return join(times.map((w) => `${dayName(Math.floor(w / DAY_MIN), lang)} ${clockOf(w, lang)}`));
}
