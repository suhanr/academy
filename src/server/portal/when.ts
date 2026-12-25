import { formatClock, formatDate } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { dhakaDay } from "./time";

const DAY_MS = 86_400_000;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const daysFrom = (date: Date, now: Date) => Math.round((dhakaDay(date).getTime() - dhakaDay(now).getTime()) / DAY_MS);
const relative = (days: number, lang: Lang) => cap(new Intl.RelativeTimeFormat(lang === "bn" ? "bn-BD" : "en-US", { numeric: "auto" }).format(days, "day"));

/** When something happens, the way people say it: "আজ, রাত ৮টা", "শুক্রবার, বিকাল ৩টা", "৯ জানুয়ারি, সকাল ১০টা". */
export function friendlyTime(date: Date, lang: Lang, now: Date = new Date()): string {
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...o, timeZone: "Asia/Dhaka" }).format(date);
  const days = daysFrom(date, now);
  const day = days === 0 || days === 1 ? relative(days, lang) : days > 1 && days < 7 ? part({ weekday: "long" }) : part({ day: "numeric", month: "long" });
  return `${day}, ${formatClock(date, lang)}`;
}

/** How long ago, in calendar days: "আজ", "গতকাল", "৫ দিন আগে"; a date after a month. */
export function friendlyAgo(date: Date, lang: Lang, now: Date = new Date()): string {
  const days = daysFrom(date, now);
  return days < -30 ? formatDate(date, lang) : relative(Math.min(0, days), lang);
}

export const isPast = (date: Date, now: Date = new Date()) => date.getTime() <= now.getTime();
