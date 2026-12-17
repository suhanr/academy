import Link from "next/link";
import { CourseCardView } from "@/components/CourseCardView";
import { Icon } from "@/components/ui/Icon";
import { CATEGORIES, LEVELS } from "@/lib/catalog-meta";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { listPublishedCourses, normalizeFilters } from "@/server/courses/catalog";

export const metadata = { title: "Courses" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  const lang = await getLang();
  const t = getT(lang);
  const raw = await searchParams;
  const f = normalizeFilters({
    q: first(raw.q),
    category: first(raw.category),
    level: first(raw.level),
    price: first(raw.price),
    sort: first(raw.sort),
  });
  const courses = await listPublishedCourses(f);
  const filtered = f.q !== "" || f.category !== "" || f.level !== "" || f.price !== "";

  const field =
    "mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";
  const label = "block text-sm font-semibold text-slate-800";

  return (
    <main>
      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-brand-900 text-white">
        <div className="mx-auto max-w-[76rem] px-3.5 py-12 sm:px-8">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("courses.heroTitle")}</h1>
          <p className="mt-2 max-w-2xl text-brand-100">{t("courses.intro")}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-[76rem] gap-8 px-3.5 py-8 sm:px-8 lg:grid-cols-[260px_1fr]">
        <aside aria-label={t("filter.title")}>
          <form method="get" action="/courses" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:sticky lg:top-24">
            <h2 className="flex items-center gap-2 font-semibold">
              <Icon name="filter" className="h-4 w-4 text-brand-700" />
              {t("filter.title")}
            </h2>
            <div>
              <label htmlFor="q" className={label}>
                {t("search.label")}
              </label>
              <input id="q" name="q" type="search" maxLength={100} defaultValue={f.q} placeholder={t("search.placeholder")} className={field} />
            </div>
            <div>
              <label htmlFor="category" className={label}>
                {t("filter.category")}
              </label>
              <select id="category" name="category" defaultValue={f.category} className={field}>
                <option value="">{t("filter.all")}</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`category.${c}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="level" className={label}>
                {t("filter.level")}
              </label>
              <select id="level" name="level" defaultValue={f.level} className={field}>
                <option value="">{t("filter.all")}</option>
                {LEVELS.filter((l) => l !== "ALL").map((l) => (
                  <option key={l} value={l}>
                    {t(`level.${l}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="price" className={label}>
                {t("filter.price")}
              </label>
              <select id="price" name="price" defaultValue={f.price} className={field}>
                <option value="">{t("filter.all")}</option>
                <option value="free">{t("filter.free")}</option>
                <option value="paid">{t("filter.paid")}</option>
              </select>
            </div>
            <div>
              <label htmlFor="sort" className={label}>
                {t("filter.sort")}
              </label>
              <select id="sort" name="sort" defaultValue={f.sort} className={field}>
                <option value="newest">{t("sort.newest")}</option>
                <option value="priceAsc">{t("sort.priceAsc")}</option>
                <option value="priceDesc">{t("sort.priceDesc")}</option>
              </select>
            </div>
            <button type="submit" className="min-h-11 w-full cursor-pointer rounded-lg bg-brand-600 font-semibold text-white transition-colors hover:bg-brand-700">
              {t("filter.apply")}
            </button>
            {filtered || f.sort !== "newest" ? (
              <Link href="/courses" className="block text-center text-sm font-medium text-brand-700 hover:underline">
                {t("filter.clear")}
              </Link>
            ) : null}
          </form>
        </aside>

        <section aria-live="polite">
          <p className="mb-4 text-sm font-medium text-slate-700">
            {formatNumber(courses.length, lang)} {t("courses.found")}
            {f.q ? (
              <>
                {" · "}
                {t("courses.resultsFor")}: <strong>{f.q}</strong>
              </>
            ) : null}
          </p>
          {courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-700">
              <Icon name="search" className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3">{filtered ? t("courses.noMatch") : t("course.noCourses")}</p>
            </div>
          ) : (
            <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {courses.map((c) => (
                <CourseCardView key={c.id} course={c} lang={lang} t={t} />
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="mx-auto max-w-[76rem] px-3.5 pb-12 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-6">
          <div>
            <h2 className="text-lg font-bold text-brand-900">{t("request.ctaTitle")}</h2>
            <p className="text-brand-900">{t("request.ctaBody")}</p>
          </div>
          <Link href="/courses/request" className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700">
            {t("request.ctaButton")}
          </Link>
        </div>
      </div>
    </main>
  );
}
