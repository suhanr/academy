import Link from "next/link";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon } from "@/components/ui/Icon";
import { categoryIcon } from "@/components/ui/category";
import { isCategory } from "@/lib/catalog-meta";
import { formatBdt, formatNumber, formatTotalDuration } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { CourseCard } from "@/server/courses/catalog";

export function priceLabel(priceBdt: number, lang: Lang, t: (key: MessageKey) => string): string {
  return priceBdt === 0 ? t("course.free") : formatBdt(priceBdt, lang);
}

/** One course in a grid: generated cover, topic, title, instructor, quick facts and price. The whole card is one link. */
export function CourseCardView({
  course,
  lang,
  t,
  progress,
}: {
  course: CourseCard;
  lang: Lang;
  t: (key: MessageKey) => string;
  /** When set (dashboard), shows progress instead of the price. */
  progress?: number;
}) {
  const duration = formatTotalDuration(course.totalDurationSec, lang);
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-lift focus-within:ring-2 focus-within:ring-indigo-600">
      <div className="relative">
        <CourseCover theme={course.coverTheme} icon={categoryIcon(course.category)} />
        {course.isDemo ? (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 shadow-sm">
            {t("course.demo")}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-5">
        {isCategory(course.category) ? (
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{t(`category.${course.category}`)}</p>
        ) : null}
        <h3 className="mt-1 text-lg font-semibold leading-snug text-slate-900">
          <Link
            href={`/courses/${encodeURIComponent(course.slug)}`}
            className="after:absolute after:inset-0 group-hover:text-indigo-700 focus:outline-none"
          >
            {course.title}
          </Link>
        </h3>
        {course.instructorName ? <p className="mt-1 text-sm text-slate-600">{course.instructorName}</p> : null}
        <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-700">{course.summary}</p>
        <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
          <li className="inline-flex items-center gap-1.5">
            <Icon name="layers" className="h-3.5 w-3.5" />
            {formatNumber(course.lessonCount, lang)} {t("course.lessonsCount")}
          </li>
          {duration ? (
            <li className="inline-flex items-center gap-1.5">
              <Icon name="clock" className="h-3.5 w-3.5" />
              {duration}
            </li>
          ) : null}
          <li className="inline-flex items-center gap-1.5">
            <Icon name="target" className="h-3.5 w-3.5" />
            {t(`level.${course.level}`)}
          </li>
        </ul>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          {progress === undefined ? (
            <span className={`text-lg font-bold ${course.priceBdt === 0 ? "text-emerald-700" : "text-slate-900"}`}>
              {priceLabel(course.priceBdt, lang, t)}
            </span>
          ) : (
            <span className="text-sm font-semibold text-slate-900">{formatNumber(progress, lang)}%</span>
          )}
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700">
            {t("course.viewDetails")}
            <Icon name="arrowRight" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </li>
  );
}
