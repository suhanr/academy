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
