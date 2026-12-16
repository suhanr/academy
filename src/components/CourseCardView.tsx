import Link from "next/link";
import { formatBdt, formatNumber } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { CourseCard } from "@/server/courses/catalog";

export function priceLabel(priceBdt: number, lang: Lang, t: (key: MessageKey) => string): string {
  return priceBdt === 0 ? t("course.free") : formatBdt(priceBdt, lang);
}

/** One course in a grid. Text only; the whole title is the link (details are one click away). */
export function CourseCardView({
  course,
  lang,
  t,
}: {
  course: CourseCard;
  lang: Lang;
  t: (key: MessageKey) => string;
}) {
  return (
    <li className="flex flex-col rounded-lg border border-slate-200 p-4 shadow-sm focus-within:ring-2 focus-within:ring-slate-900">
      <h3 className="text-lg font-semibold">
        <Link href={`/courses/${encodeURIComponent(course.slug)}`} className="hover:underline focus:outline-none">
          {course.title}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-700">{course.summary}</p>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="font-semibold">{priceLabel(course.priceBdt, lang, t)}</span>
        <span className="text-slate-600">
          {t("course.lessons")}: {formatNumber(course.lessonCount, lang)}
        </span>
      </div>
    </li>
  );
}
