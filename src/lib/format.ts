import type { Lang } from "@/lib/i18n";

const LOCALES: Record<Lang, string> = { bn: "bn-BD", en: "en-US" };

/** Whole-taka price such as "৳১,২০০" (bn) or "৳1,200" (en). */
export function formatBdt(amount: number, lang: Lang): string {
  return `৳${new Intl.NumberFormat(LOCALES[lang]).format(amount)}`;
}

/** Plain count such as "১২" (bn) or "12" (en). */
export function formatNumber(n: number, lang: Lang): string {
  return new Intl.NumberFormat(LOCALES[lang]).format(n);
}

const DAY_PARTS: [number, string][] = [[20, "রাত"], [18, "সন্ধ্যা"], [15, "বিকাল"], [12, "দুপুর"], [6, "সকাল"], [4, "ভোর"], [0, "রাত"]];

/** Clock time in Bangladesh time the way people say it: "রাত ৮টা", "বিকাল ৩:৩০"; "8:00 PM" in English. */
export function formatClock(date: Date, lang: Lang): string {
  if (lang === "en") return new Intl.DateTimeFormat(LOCALES.en, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" }).format(date);
  const dhaka = new Date(date.getTime() + 6 * 60 * 60 * 1000);
  const [hour, minute] = [dhaka.getUTCHours(), dhaka.getUTCMinutes()];
  const h = formatNumber(hour % 12 || 12, lang);
  const clock = minute === 0 ? `${h}টা` : `${h}:${new Intl.NumberFormat(LOCALES[lang], { minimumIntegerDigits: 2 }).format(minute)}`;
  return `${DAY_PARTS.find(([from]) => hour >= from)![1]} ${clock}`;
}

/** Date and time in Bangladesh time, so the trainer sees the same clock as the students. */
export function formatDateTime(date: Date, lang: Lang): string {
  return `${formatDate(date, lang)}, ${formatClock(date, lang)}`;
}

/** Lesson length as m:ss ("5:03" / "৫:০৩"); minutes are not capped, so 75 minutes reads "75:00". */
export function formatDuration(totalSec: number, lang: Lang): string {
  const sec = Math.max(0, Math.round(totalSec));
  const minutes = new Intl.NumberFormat(LOCALES[lang]).format(Math.floor(sec / 60));
  const seconds = new Intl.NumberFormat(LOCALES[lang], { minimumIntegerDigits: 2 }).format(sec % 60);
  return `${minutes}:${seconds}`;
}

/** Calendar date in Bangladesh time, e.g. "Mar 2, 2026". */
export function formatDate(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: "medium", timeZone: "Asia/Dhaka" }).format(date);
}

/** "শনিবার, ২ জানুয়ারি" in Bangladesh time: the day of a class. */
export function formatDay(date: Date, lang: Lang): string {
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALES[lang], { ...o, timeZone: "Asia/Dhaka" }).format(date);
  return `${part({ weekday: "long" })}, ${part({ day: "numeric", month: "long" })}`;
}

/** Total course length such as "2h 30m" (en) or "২ ঘণ্টা ৩০ মিনিট" (bn); empty string when unknown. */
export function formatTotalDuration(totalSec: number, lang: Lang): string {
  if (totalSec <= 0) return "";
  const totalMin = Math.max(1, Math.round(totalSec / 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const n = (v: number) => new Intl.NumberFormat(LOCALES[lang]).format(v);
  if (lang === "bn") return [h > 0 ? `${n(h)} ঘণ্টা` : "", m > 0 ? `${n(m)} মিনিট` : ""].filter(Boolean).join(" ");
  return [h > 0 ? `${n(h)}h` : "", m > 0 ? `${n(m)}m` : ""].filter(Boolean).join(" ");
}
