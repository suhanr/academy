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
    <li className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-within:ring-2 focus-within:ring-indigo-600">
      <div
        aria-hidden="true"
        className="flex h-32 items-center justify-center bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-4xl font-bold text-white/90"
      >
        {course.title.trim().charAt(0).toUpperCase()}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-lg font-semibold">
          <Link href={`/courses/${encodeURIComponent(course.slug)}`} className="after:absolute after:inset-0 hover:text-indigo-700 focus:outline-none">
            {course.title}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-700">{course.summary}</p>
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="rounded-full bg-indigo-50 px-3 py-1 font-semibold text-indigo-700">{priceLabel(course.priceBdt, lang, t)}</span>
          <span className="text-slate-600">
            {t("course.lessons")}: {formatNumber(course.lessonCount, lang)}
          </span>
        </div>
      </div>
    </li>
  );
}
