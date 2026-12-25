import { formatDate } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { dhakaDay } from "./time";

const DAY_MS = 86_400_000;
const PERIODS: [number, string][] = [[20, "রাত"], [18, "সন্ধ্যা"], [15, "বিকাল"], [12, "দুপুর"], [6, "সকাল"], [4, "ভোর"], [0, "রাত"]];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const daysFrom = (date: Date, now: Date) => Math.round((dhakaDay(date).getTime() - dhakaDay(now).getTime()) / DAY_MS);
const relative = (days: number, lang: Lang) => cap(new Intl.RelativeTimeFormat(lang === "bn" ? "bn-BD" : "en-US", { numeric: "auto" }).format(days, "day"));

/** When something happens, the way people say it: "আজ, রাত ৮টা", "শুক্রবার, বিকাল ৩টা", "৯ জানুয়ারি, সকাল ১০টা". */
export function friendlyTime(date: Date, lang: Lang, now: Date = new Date()): string {
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...o, timeZone: "Asia/Dhaka" }).format(date);
  const days = daysFrom(date, now);
  const day = days === 0 || days === 1 ? relative(days, lang) : days > 1 && days < 7 ? part({ weekday: "long" }) : part({ day: "numeric", month: "long" });
  if (lang === "en") return `${day}, ${part({ hour: "numeric", minute: "2-digit" })}`;
  const dhaka = new Date(date.getTime() + 6 * 60 * 60 * 1000);
  const [hour, minute] = [dhaka.getUTCHours(), dhaka.getUTCMinutes()];
  const num = (v: number, digits = 1) => new Intl.NumberFormat(locale, { minimumIntegerDigits: digits }).format(v);
  const clock = minute === 0 ? `${num(hour % 12 || 12)}টা` : `${num(hour % 12 || 12)}:${num(minute, 2)}`;
  return `${day}, ${PERIODS.find(([from]) => hour >= from)![1]} ${clock}`;
}

/** How long ago, in calendar days: "আজ", "গতকাল", "৫ দিন আগে"; a date after a month. */
export function friendlyAgo(date: Date, lang: Lang, now: Date = new Date()): string {
  const days = daysFrom(date, now);
  return days < -30 ? formatDate(date, lang) : relative(Math.min(0, days), lang);
}

export const isPast = (date: Date, now: Date = new Date()) => date.getTime() <= now.getTime();
