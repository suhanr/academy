import Link from "next/link";
import { CourseCardView } from "@/components/CourseCardView";
import { Faq } from "@/components/Faq";
import { HeroStage } from "@/components/home/HeroStage";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon, type IconName } from "@/components/ui/Icon";
import { categoryIcon } from "@/components/ui/category";
import { CATEGORIES } from "@/lib/catalog-meta";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { parseYouTubeId, youTubeEmbedUrl } from "@/lib/youtube";
import { countByCategory, listPublishedCourses } from "@/server/courses/catalog";
import { getSetting } from "@/server/settings/service";

const FEATURED_COUNT = 6;

export default async function HomePage() {
  const lang = await getLang();
  const t = getT(lang);
  const [all, counts, heroVideo] = await Promise.all([listPublishedCourses(), countByCategory(), getSetting("hero.videoUrl")]);
  const courses = all.slice(0, FEATURED_COUNT);
  const topics = CATEGORIES.filter((c) => (counts.get(c) ?? 0) > 0);
  const videoId = parseYouTubeId(heroVideo);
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
  const focus = [1, 2, 3, 4].map((n) => ({
    title: t(`home.focus.${n}.title` as "home.focus.1.title"),
    body: t(`home.focus.${n}.body` as "home.focus.1.body"),
  }));
  const points = [t("home.hero.point1"), t("home.hero.point2"), t("home.hero.point3")];
  const fan = all.slice(0, 3);

  return (
    <main>
      {/* Hero: a dark stage with the video in a glass frame. */}
      <HeroStage className="stage overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[5fr_7fr] lg:gap-10 lg:pb-28 lg:pt-20">
          <div>
            <h1 className="press letterpress-dark text-4xl leading-[1.25] sm:text-5xl lg:text-[3.4rem]">{t("home.hero.title")}</h1>
            <p className="rise d2 mt-6 max-w-xl text-lg leading-relaxed text-slate-300">{t("home.hero.subtitle")}</p>
            <div className="rise d3 mt-9 flex flex-wrap items-center gap-3">
              <Link href="/courses" className="btn-gloss">
                {t("home.browse")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
              <Link href="/about" className="btn-glass">
                {t("home.hero.about")}
              </Link>
            </div>
            <ul className="rise d4 mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
              {points.map((p) => (
                <li key={p} className="inline-flex items-center gap-2">
                  <Icon name="check" className="h-4 w-4 text-brand-300" />
                  {p}
                </li>
              ))}
            </ul>
          </div>

          <div className="rise d2 relative">
            <div
              className="glass-dark sheen relative rounded-[1.75rem] p-2.5 sm:p-3"
              style={{ transform: "perspective(1400px) rotateY(calc(var(--px) * -3deg)) rotateX(calc(var(--py) * 3deg))", transition: "transform 0.2s ease-out" }}
            >
              <div className="relative aspect-video overflow-hidden rounded-[1.25rem] bg-slate-950 ring-1 ring-white/10">
                {videoId ? (
                  <iframe
                    src={youTubeEmbedUrl(videoId)}
                    title={t("home.hero.videoTitle")}
                    className="absolute inset-0 h-full w-full"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                ) : (
                  <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(40rem_20rem_at_30%_20%,rgba(38,191,169,0.35),transparent),linear-gradient(135deg,#0d2238,#0a1424)]">
                    {fan.map((c, i) => (
                      <div
                        key={c.id}
                        className="absolute w-[46%] overflow-hidden rounded-xl shadow-2xl ring-1 ring-white/20"
                        style={{ transform: `translateX(${(i - 1) * 34}%) rotate(${(i - 1) * 7}deg) translateY(${i === 1 ? -4 : 6}%)`, zIndex: i === 1 ? 2 : 1 }}
                      >
                        <CourseCover theme={c.coverTheme} icon={categoryIcon(c.category)} image={c.thumbnailUrl} />
                      </div>
                    ))}
                  </div>
                )}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.14),transparent_35%)]" />
              </div>
            </div>

            <div aria-hidden="true" className="absolute -bottom-7 left-3 hidden sm:block" style={{ transform: "translate3d(calc(var(--px) * -16px), calc(var(--py) * -10px), 0)" }}>
              <div className="drift glass-dark w-72 rounded-2xl p-4">
                <p className="flex items-center gap-2 text-xs text-brand-200">
                  <Icon name="zap" className="h-3.5 w-3.5 text-amber-300" />
                  {t("home.hero.promptLabel")}
                </p>
                <p className="mt-2 text-[0.95rem] leading-snug text-white">
                  <span className="typed caret">{t("home.hero.prompt")}</span>
                </p>
              </div>
            </div>
            <div aria-hidden="true" className="absolute -right-3 -top-5 hidden sm:block" style={{ transform: "translate3d(calc(var(--px) * 14px), calc(var(--py) * 8px), 0)" }}>
              <div className="drift glass-dark flex items-center gap-2.5 rounded-full py-2 pl-2.5 pr-4 text-sm font-medium text-white" style={{ animationDelay: "-3s" }}>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-300 opacity-70" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-300" />
                </span>
                {t("nav.live")}
              </div>
            </div>
          </div>
        </div>
      </HeroStage>

      {/* Topics */}
      {topics.length > 0 ? (
        <section aria-labelledby="topics-title" className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
          <h2 id="topics-title" className="impress letterpress text-3xl sm:text-4xl">
            {t("home.cat.title")}
          </h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {topics.map((c) => (
              <li key={c} className="settle">
                <Link href={`/courses?category=${c}`} className="sheet group flex min-h-20 items-center gap-4 p-4">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-b from-brand-50 to-brand-100 text-brand-700 shadow-[inset_0_1px_0_#fff,0_1px_2px_rgba(10,20,36,0.12)] transition-colors group-hover:from-brand-400 group-hover:to-brand-600 group-hover:text-white">
                    <Icon name={c} className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block text-lg">{t(`category.${c}`)}</span>
                    <span className="text-sm text-slate-600">
                      {formatNumber(counts.get(c) ?? 0, lang)} {t("home.cat.courses")}
                    </span>
                  </span>
                  <Icon name="chevronRight" className="h-5 w-5 text-slate-400 transition-transform group-hover:translate-x-1" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Featured courses */}
      <section aria-labelledby="featured-title" className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="featured-title" className="impress letterpress text-3xl sm:text-4xl">
            {t("home.featured.title")}
          </h2>
          <Link href="/courses" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">
            {t("home.viewAll")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>
        {courses.length === 0 ? (
          <p className="mt-6 text-slate-700">{t("course.noCourses")}</p>
        ) : (
          <ul className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <CourseCardView key={c.id} course={c} lang={lang} t={t} />
            ))}
          </ul>
        )}
      </section>

      {/* The AI focus: a dark chapter with an oversized watermark that drifts as you scroll. */}
      <section aria-labelledby="focus-title" className="stage relative mt-24 overflow-hidden">
        <span
          aria-hidden="true"
          className="parallax pointer-events-none absolute -right-6 top-6 select-none font-display text-[16rem] leading-none text-white/[0.04] sm:text-[24rem]"
          style={{ "--shift": "-140px" } as React.CSSProperties}
        >
          AI
        </span>
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[4fr_7fr] lg:py-28">
          <div>
            <h2 id="focus-title" className="impress letterpress-dark text-3xl leading-tight sm:text-5xl">
              {t("home.focus.title")}
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-slate-300">{t("home.focus.lead")}</p>
            <Link href="/courses" className="btn-gloss mt-8">
              {t("home.focus.cta")}
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          </div>
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {focus.map((f) => (
              <li key={f.title} className="group relative px-2 py-6 transition-colors duration-300 hover:bg-white/[0.04] sm:px-5">
                <div className="flex items-start gap-5">
                  <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-brand-300 transition-all duration-300 group-hover:border-brand-300 group-hover:bg-brand-300 group-hover:text-slate-950">
                    <Icon name="arrowRight" className="h-4 w-4 -rotate-45 transition-transform duration-300 group-hover:rotate-0" />
                  </span>
                  <div>
                    <h3 className="text-2xl text-white sm:text-3xl">{f.title}</h3>
                    <p className="mt-1.5 max-w-xl text-slate-300">{f.body}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Why us */}
      <section aria-labelledby="why-title" className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
        <h2 id="why-title" className="impress letterpress max-w-2xl text-3xl sm:text-4xl">
          {t("home.why.title")}
        </h2>
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
          {why.map((w, i) => (
            <li key={w.title} className={`settle sheet sheet-hover p-7 ${i === 0 || i === 3 ? "lg:col-span-4" : "lg:col-span-2"}`}>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-brand-400 to-brand-700 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_8px_18px_-6px_rgba(10,124,107,0.7)]">
                <Icon name={w.icon} className="h-6 w-6" />
              </span>
              <h3 className="mt-5 text-xl">{w.title}</h3>
              <p className="mt-2 max-w-md text-slate-700">{w.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works: a real sequence, so the steps are numbered and joined by a line. */}
      <section id="how" aria-labelledby="how-title" className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
        <h2 id="how-title" className="impress letterpress text-3xl sm:text-4xl">
          {t("home.how.title")}
        </h2>
        <ol className="relative mt-10 grid gap-6 md:grid-cols-3">
          <span aria-hidden="true" className="absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-transparent via-brand-400/60 to-transparent md:block" />
          {steps.map((s, i) => (
            <li key={s.title} className="settle relative text-center md:px-6">
              <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-b from-slate-800 to-slate-950 text-xl text-brand-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_10px_20px_-8px_rgba(10,20,36,0.6)]">
                {formatNumber(i + 1, lang)}
              </span>
              <h3 className="mt-5 text-xl">{s.title.replace(/^[\d০-৯]+\.\s*/, "")}</h3>
              <p className="mx-auto mt-2 max-w-xs text-slate-700">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-title" className="mx-auto max-w-3xl px-4 pt-24 sm:px-6">
        <h2 id="faq-title" className="impress letterpress text-center text-3xl sm:text-4xl">
          {t("home.faq.title")}
        </h2>
        <div className="mt-8">
          <Faq t={t} limit={4} />
        </div>
        <p className="mt-4 text-center">
          <Link href="/faq" className="font-semibold text-brand-700 hover:underline">
            {t("home.faq.more")}
          </Link>
        </p>
      </section>

      {/* Final call to action */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
        <div className="stage sheen relative overflow-hidden rounded-[2rem] px-6 py-16 text-center shadow-lift sm:px-12">
          <h2 className="letterpress-dark relative text-3xl sm:text-5xl">{t("home.cta.title")}</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-lg text-slate-300">{t("home.cta.body")}</p>
          <div className="relative mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="btn-gloss">
              {t("nav.register")}
            </Link>
            <Link href="/courses" className="btn-glass">
              {t("home.browse")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
