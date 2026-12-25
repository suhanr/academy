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

/** One course in the list: cover, topic, title, instructor, quick facts and price. The whole card is one link. `wide` fills a row of its own. */
export function CourseCardView({ course, lang, t, eager = false, wide = false }: { course: CourseCard; lang: Lang; t: (key: MessageKey) => string; eager?: boolean; wide?: boolean }) {
  const duration = formatTotalDuration(course.totalDurationSec, lang);
  const facts = [t("public.courses.lessons").replace("{n}", formatNumber(course.lessonCount, lang)), duration, t(`level.${course.level}`)].filter(Boolean);
  return (
    <li className={`group relative flex flex-col bg-white transition-shadow focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600 hover:shadow-[0_18px_40px_-22px_rgb(1_9_22/0.5)] ${wide ? "dt:grid dt:grid-cols-[7fr_5fr] dt:items-stretch" : ""}`}>
      <div className="relative">
        <CourseCover eager={eager} theme={course.coverTheme} icon={categoryIcon(course.category)} image={course.thumbnailUrl} />
        {course.isDemo ? <span className="absolute left-0 top-0 bg-white px-2.5 py-1 text-[14px] font-medium text-brand-600">{t("course.demo")}</span> : null}
      </div>
      <div className={`flex flex-1 flex-col p-5 tb:p-6 ${wide ? "dt:p-10" : ""}`}>
        {isCategory(course.category) ? <p className="label text-brand-600">{t(`category.${course.category}`)}</p> : null}
        <h3 className={`mt-2 break-words text-[22px] font-medium leading-snug text-slate-950 ${wide ? "tb:text-[30px] dt:text-[40px]" : "tb:text-[24px]"}`}>
          <Link href={`/courses/${encodeURIComponent(course.slug)}`} className="outline-none transition-colors after:absolute after:inset-0 group-hover:text-brand-600">
            {course.title}
          </Link>
        </h3>
        {course.instructorName ? <p className="mt-1.5 text-[15px] text-[#3f4654]">{course.instructorName}</p> : null}
        <p className={`mt-3 flex-1 break-words leading-[1.6] text-[#303a49] ${wide ? "text-[17px] tb:text-[18px]" : "line-clamp-3 text-[16px]"}`}>{course.summary}</p>
        <p className="mt-5 text-[15px] text-[#3f4654]">{facts.join(" · ")}</p>
        <p className="mt-4 flex items-end justify-between gap-4 border-t border-slate-950/16 pt-4">
          <span className="jost text-[28px] leading-none! text-slate-950">{priceLabel(course.priceBdt, lang, t)}</span>
          <span className="inline-flex items-center gap-1.5 text-[15px] font-medium text-brand-600">
            {t("course.viewDetails")}
            <Icon name="arrowRight" className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </span>
        </p>
      </div>
    </li>
  );
}
