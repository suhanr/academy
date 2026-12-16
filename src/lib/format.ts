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

/** Date and time in Bangladesh time, so the trainer sees the same clock as the students. */
export function formatDateTime(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALES[lang], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(date);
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
