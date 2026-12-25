import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CourseCardView } from "@/components/CourseCardView";
import { PageHead } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { CATEGORIES, LEVELS } from "@/lib/catalog-meta";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { pageMeta } from "@/lib/page-meta";
import { listPublishedCourses, normalizeFilters } from "@/server/courses/catalog";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function readFilters(searchParams: SearchParams) {
  const raw = await searchParams;
  return normalizeFilters({ q: first(raw.q), category: first(raw.category), level: first(raw.level), price: first(raw.price), sort: first(raw.sort) });
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = getT(lang);
  // Every filtered view points to the plain list as its one address.
  return pageMeta({ title: t("courses.title"), description: t("public.meta.coursesBody"), path: "/courses", lang });
}

function Choice({ name, label, value, children }: { name: string; label: string; value: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={name} className="block text-[15px] font-medium text-white/85">
        {label}
      </label>
      <div className="relative mt-1.5">
        <select id={name} name={name} defaultValue={value} className="block h-12 w-full cursor-pointer appearance-none truncate border border-white/30 bg-ink/40 pl-3.5 pr-10 text-[16px] text-white hover:border-white/60">
          {children}
        </select>
        <Icon name="chevronDown" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70" />
      </div>
    </div>
  );
}

export default async function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  const lang = await getLang();
  const t = getT(lang);
  const f = await readFilters(searchParams);
  const courses = await listPublishedCourses(f);
  const narrowed = f.category !== "" || f.level !== "" || f.price !== "";
  const changed = narrowed || f.q !== "" || f.sort !== "newest";
  // A new site has one course or a few: nothing to search there yet.
  const searchable = changed || courses.length > 3;

  return (
    <main className="bg-paper text-slate-950">
      <PageHead crumb={t("courses.title")} title={t("courses.heroTitle")} lead={courses.length > 0 || changed ? t("courses.intro") : undefined}>
        {searchable ? (
          <form method="get" action="/courses" className="mt-10 max-w-4xl">
            <div className="flex bg-white">
              <label htmlFor="q" className="sr-only">
                {t("search.label")}
              </label>
              <Icon name="search" className="ml-4 hidden h-5 w-5 shrink-0 self-center text-[#3f4654] min-[400px]:block" />
              <input id="q" name="q" type="search" maxLength={100} defaultValue={f.q} placeholder={t("search.placeholder")} className="h-14 min-w-0 flex-1 bg-transparent px-3.5 text-[17px] text-slate-950 outline-none placeholder:text-[#5b6472] focus-visible:shadow-[inset_0_-3px_0_var(--color-brand-600)]" />
              <button type="submit" className="btn-ink h-14 shrink-0">
                {t("search.submit")}
              </button>
            </div>
            <details open={narrowed || f.sort !== "newest"} className="group mt-3">
              <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[16px] font-medium text-white/90 hover:text-white">
                <Icon name="filter" className="h-4 w-4" />
                {t("public.courses.more")}
                <Icon name="chevronDown" className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <div className="grid gap-4 pt-3 min-[480px]:grid-cols-2 dt:grid-cols-4">
                <Choice name="category" label={t("filter.category")} value={f.category}>
                  <option value="">{t("filter.all")}</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`category.${c}`)}
                    </option>
                  ))}
                </Choice>
                <Choice name="level" label={t("filter.level")} value={f.level}>
                  <option value="">{t("filter.all")}</option>
                  {LEVELS.filter((l) => l !== "ALL").map((l) => (
                    <option key={l} value={l}>
                      {t(`level.${l}`)}
                    </option>
                  ))}
                </Choice>
                <Choice name="price" label={t("filter.price")} value={f.price}>
                  <option value="">{t("filter.all")}</option>
                  <option value="free">{t("filter.free")}</option>
                  <option value="paid">{t("filter.paid")}</option>
                </Choice>
                <Choice name="sort" label={t("filter.sort")} value={f.sort}>
                  <option value="newest">{t("sort.newest")}</option>
                  <option value="priceAsc">{t("sort.priceAsc")}</option>
                  <option value="priceDesc">{t("sort.priceDesc")}</option>
                </Choice>
              </div>
              <button type="submit" className="btn-light mt-4">
                {t("filter.apply")}
              </button>
            </details>
          </form>
        ) : null}
      </PageHead>

      <section aria-labelledby="found" className="px-page pb-24 pt-8">
        <div className="sec-head label on-light">
          <h2 id="found" className="min-w-0 break-words">
            {courses.length === 1 ? t("public.courses.foundOne") : t("public.courses.found").replace("{n}", formatNumber(courses.length, lang))}
            {f.q ? ` · “${f.q}”` : ""}
          </h2>
          {changed ? (
            <Link href="/courses" className="-my-3 inline-flex min-h-11 shrink-0 items-center text-brand-600 underline-offset-4 hover:underline">
              {t("filter.clear")}
            </Link>
          ) : null}
        </div>
        {courses.length === 0 ? (
          <p className="max-w-xl pt-12 text-[19px] leading-[1.6] text-[#303a49]">{changed ? t("courses.noMatch") : t("course.noCourses")}</p>
        ) : (
          <ul className={`grid gap-5 pt-10 ${courses.length === 1 ? "" : courses.length === 2 ? "tb:grid-cols-2" : "tb:grid-cols-2 dt:grid-cols-3"}`}>
            {courses.map((c, i) => (
              <CourseCardView key={c.id} course={c} lang={lang} t={t} eager={i === 0} wide={courses.length === 1} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ask-title" className="bg-brand-600 px-page py-16 text-white tb:py-20">
        <div className="flex flex-col gap-8 dt:flex-row dt:items-end dt:justify-between">
          <div className="max-w-3xl">
            <h2 id="ask-title" className="jost t-faq">
              {t("request.ctaTitle")}
            </h2>
            <p className="mt-5 max-w-xl text-[17px] leading-[1.6] text-white/85">{t("request.ctaBody")}</p>
          </div>
          <Link href="/courses/request" className="flex min-h-[60px] w-full items-center justify-between gap-4 bg-white px-6 text-lg font-medium text-brand-600 transition-colors hover:bg-slate-50 dt:w-[400px]">
            {t("request.ctaButton")}
            <Icon name="arrowRight" className="h-5 w-5" />
          </Link>
        </div>
      </section>
    </main>
  );
}
