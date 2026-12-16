import Link from "next/link";
import { CourseCardView } from "@/components/CourseCardView";
import { Faq } from "@/components/Faq";
import { Icon, type IconName } from "@/components/ui/Icon";
import { CATEGORIES } from "@/lib/catalog-meta";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { countByCategory, listPublishedCourses } from "@/server/courses/catalog";

const FEATURED_COUNT = 6;

export default async function HomePage() {
  const lang = await getLang();
  const t = getT(lang);
  const [all, counts] = await Promise.all([listPublishedCourses(), countByCategory()]);
  const courses = all.slice(0, FEATURED_COUNT);
  const topics = CATEGORIES.filter((c) => (counts.get(c) ?? 0) > 0);
  const steps = [
    { title: t("home.how.step1.title"), body: t("home.how.step1.body") },
    { title: t("home.how.step2.title"), body: t("home.how.step2.body") },
    { title: t("home.how.step3.title"), body: t("home.how.step3.body") },
  ];
  const why: Array<{ icon: IconName; title: string; body: string }> = [
    { icon: "video", title: t("home.why.1.title"), body: t("home.why.1.body") },
    { icon: "quiz", title: t("home.why.2.title"), body: t("home.why.2.body") },
    { icon: "calendar", title: t("home.why.3.title"), body: t("home.why.3.body") },
    { icon: "award", title: t("home.why.4.title"), body: t("home.why.4.body") },
  ];
  const points = [t("home.hero.point1"), t("home.hero.point2"), t("home.hero.point3")];

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60rem_30rem_at_80%_-10%,rgba(99,102,241,0.55),transparent),radial-gradient(40rem_24rem_at_0%_100%,rgba(124,58,237,0.35),transparent)]" />
        <div aria-hidden="true" className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-sm font-medium text-indigo-100">
              <Icon name="zap" className="h-4 w-4 text-amber-300" />
              {t("home.hero.eyebrow")}
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">{t("home.hero.title")}</h1>
            <p className="mt-5 max-w-xl text-lg text-slate-300">{t("home.hero.subtitle")}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/courses"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-6 font-semibold text-indigo-700 shadow-lg transition-colors hover:bg-indigo-50"
              >
                {t("home.browse")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
              <a
                href="#how"
                className="inline-flex min-h-12 items-center rounded-xl border border-white/30 px-6 font-semibold text-white transition-colors hover:bg-white/10"
              >
                {t("home.hero.how")}
              </a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
              {points.map((p) => (
                <li key={p} className="inline-flex items-center gap-2">
                  <Icon name="check" className="h-4 w-4 text-emerald-400" />
                  {p}
                </li>
              ))}
            </ul>
          </div>

          {/* A picture of the product itself: a course card with progress, a passed quiz and a live session. */}
          <div aria-hidden="true" className="relative mx-auto hidden w-full max-w-md lg:block">
            <div className="rounded-3xl border border-white/15 bg-white/10 p-4 shadow-2xl backdrop-blur">
              <div className="relative aspect-video overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500">
                <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_30%_20%,#fff,transparent_40%)]" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-indigo-700 shadow-xl">
                    <Icon name="play" className="ml-0.5 h-7 w-7" />
                  </span>
                </span>
              </div>
              <div className="mt-4 space-y-3 px-1 pb-1">
                <p className="font-semibold">{t("home.hero.cardTitle")}</p>
                <p className="text-sm text-slate-300">{t("home.hero.cardLesson")}</p>
                <div className="h-2 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full w-3/5 rounded-full bg-emerald-400" />
                </div>
                <p className="text-xs text-slate-300">{t("home.hero.cardProgress")}</p>
              </div>
            </div>
            <div className="absolute -left-8 top-10 flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 shadow-xl">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <Icon name="quiz" className="h-4 w-4" />
              </span>
              {t("home.hero.chipQuiz")}
            </div>
            <div className="absolute -bottom-5 -right-4 flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 shadow-xl">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <Icon name="calendar" className="h-4 w-4" />
              </span>
              {t("nav.live")}
            </div>
          </div>
        </div>
      </section>

      {/* Topics */}
      {topics.length > 0 ? (
        <section aria-labelledby="topics-title" className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
          <h2 id="topics-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("home.cat.title")}
          </h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {topics.map((c) => (
              <li key={c}>
                <Link
                  href={`/courses?category=${c}`}
                  className="group flex min-h-16 items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card transition duration-200 hover:border-indigo-300 hover:shadow-lift"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 transition-colors group-hover:bg-indigo-600 group-hover:text-white">
                    <Icon name={c} className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{t(`category.${c}`)}</span>
                    <span className="text-sm text-slate-600">
                      {formatNumber(counts.get(c) ?? 0, lang)} {t("home.cat.courses")}
                    </span>
                  </span>
                  <Icon name="chevronRight" className="h-5 w-5 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Featured courses */}
      <section aria-labelledby="featured-title" className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="featured-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("home.featured.title")}
          </h2>
          <Link href="/courses" className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 hover:underline">
            {t("home.viewAll")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>
        {courses.length === 0 ? (
          <p className="mt-6 text-slate-700">{t("course.noCourses")}</p>
        ) : (
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <CourseCardView key={c.id} course={c} lang={lang} t={t} />
            ))}
          </ul>
        )}
      </section>

      {/* Why us */}
      <section aria-labelledby="why-title" className="mx-auto max-w-6xl px-4 pt-20 sm:px-6">
        <h2 id="why-title" className="max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">
          {t("home.why.title")}
        </h2>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {why.map((w) => (
            <li key={w.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-600/30">
                <Icon name={w.icon} className="h-6 w-6" />
              </span>
              <h3 className="mt-4 font-semibold">{w.title}</h3>
              <p className="mt-2 text-sm text-slate-700">{w.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section id="how" aria-labelledby="how-title" className="mx-auto max-w-6xl px-4 pt-20 sm:px-6">
        <h2 id="how-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("home.how.title")}
        </h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 p-6 ring-1 ring-indigo-100">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-lg font-bold text-white">{formatNumber(i + 1, lang)}</span>
              <h3 className="mt-4 font-semibold text-slate-900">{s.title.replace(/^[\d০-৯]+\.\s*/, "")}</h3>
              <p className="mt-2 text-sm text-slate-700">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-title" className="mx-auto max-w-3xl px-4 pt-20 sm:px-6">
        <h2 id="faq-title" className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
          {t("home.faq.title")}
        </h2>
        <div className="mt-8">
          <Faq t={t} limit={4} />
        </div>
        <p className="mt-4 text-center">
          <Link href="/faq" className="font-semibold text-indigo-700 hover:underline">
            {t("home.faq.more")}
          </Link>
        </p>
      </section>

      {/* Final call to action */}
      <section className="mx-auto max-w-6xl px-4 pt-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 px-6 py-12 text-center text-white shadow-lift sm:px-12">
          <div aria-hidden="true" className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10" />
          <div aria-hidden="true" className="absolute -bottom-16 -left-10 h-56 w-56 rounded-full bg-white/10" />
          <h2 className="relative text-2xl font-bold sm:text-3xl">{t("home.cta.title")}</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-indigo-100">{t("home.cta.body")}</p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="inline-flex min-h-12 items-center rounded-xl bg-white px-7 font-semibold text-indigo-700 shadow-lg hover:bg-indigo-50">
              {t("nav.register")}
            </Link>
            <Link href="/courses" className="inline-flex min-h-12 items-center rounded-xl border border-white/40 px-7 font-semibold text-white hover:bg-white/10">
              {t("home.browse")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
