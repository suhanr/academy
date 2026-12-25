import type { Metadata } from "next";
import Link from "next/link";
import { graphForCourse } from "@/components/art/graph-labels";
import { ProfessionArt } from "@/components/art/ProfessionArt";
import { ThinkingGraph, type GraphLabels } from "@/components/art/ThinkingGraph";
import { Faq } from "@/components/Faq";
import { Curriculum, previewHref } from "@/components/home/Curriculum";
import { DragRail } from "@/components/home/DragRail";
import { FitText } from "@/components/home/FitText";
import { HeroStory } from "@/components/home/HeroStory";
import { getIntro, IntroVideo } from "@/components/home/IntroVideo";
import { Lab } from "@/components/home/Lab";
import { LAB_CASES } from "@/components/home/lab-cases";
import { Letters } from "@/components/home/Letters";
import { Plan, type PlanProps } from "@/components/home/Plan";
import { Head, RevealWords, TitleRow } from "@/components/home/Section";
import { isSignature, sentenceSize, splitLead } from "@/components/home/story";
import { StackCards } from "@/components/home/StackCards";
import { StepVisual } from "@/components/home/StepVisual";
import { Teacher } from "@/components/home/Teacher";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { pageMeta } from "@/lib/page-meta";
import type { CourseDetail } from "@/server/courses/catalog";
import { getFeaturedCourse } from "@/server/home/featured";
import { getCourseOutline, type CourseOutline } from "@/server/home/outline";

// Codes for the profession cards, in the style of a course catalogue.
const PROFESSIONS = ["STU\\101", "JOB\\102", "GOV\\103", "BNK\\104", "BCS\\105", "MED\\106", "RES\\107", "ENT\\108"] as const;

// Method cards: navy, steel, blue, white, stacked as you scroll.
const CARD_TONES = [
  { card: "bg-ink text-white", body: "text-white/75", shot: "bg-brand-600" },
  { card: "bg-steel text-white", body: "text-white/75", shot: "bg-ink" },
  { card: "bg-brand-600 text-white", body: "text-white/85", shot: "bg-ink" },
  { card: "bg-white text-slate-950", body: "text-[#3f4654]", shot: "bg-brand-600" },
] as const;

const NO_OUTLINE: CourseOutline = { modules: [], lessonCount: 0, practiceCount: 0, free: [] };

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = getT(lang);
  return pageMeta({ title: t("public.meta.homeTitle"), description: t("public.meta.homeBody"), path: "/", lang, absoluteTitle: true });
}

export default async function HomePage() {
  const lang = await getLang();
  const t = getT(lang);
  const tk = (key: string) => t(key as MessageKey);
  const [course, intro] = await Promise.all([getFeaturedCourse(), getIntro()]);
  const outline = course ? await getCourseOutline(course.id) : NO_OUTLINE;
  const n2 = (v: number) => new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", { minimumIntegerDigits: 2 }).format(v);

  const lead = splitLead(t("home.hero.lead"));
  const courseHref = course ? `/courses/${course.slug}` : null;
  const freeHref = course && outline.free[0] ? previewHref(course.slug, outline.free[0].id) : null;

  // The number of chapters depends on what there is to show, so each one takes the next number.
  let chapter = 0;
  const next = () => String(++chapter).padStart(2, "0");

  const graph = graphForCourse(
    {
      base: t("home.scene.base"),
      baseSub: t("home.graph.baseSub"),
      lang: t("home.scene.tag1"),
      langSub: t("home.graph.langSub"),
      logic: t("home.scene.tag2"),
      logicSub: t("home.graph.logicSub"),
      resp: t("home.scene.tag3"),
      respSub: t("home.graph.respSub"),
      mid: t("home.scene.mid"),
      midSub: t("home.graph.midSub"),
      prompt: t("home.graph.promptTitle"),
      promptSub: t("home.graph.promptSub"),
      verify: t("home.graph.verifyTitle"),
      verifySub: t("home.graph.verifySub"),
      tools: t("home.scene.top"),
      toolsSub: t("home.graph.toolsSub"),
      step1: t("home.scene.step1"),
      step2: t("home.scene.step2"),
      core: t("home.graph.core"),
    } satisfies GraphLabels,
    outline.modules,
  );

  return (
    <main className="bg-ink text-white">
      {/* The hero, told as a story while you scroll: the headline, the lead one sentence at a time, then the video. Same on every screen. */}
      <section id="hero" className="bg-ink">
        <HeroStory
          headline={
            <>
              <Letters text={t("home.hero.h1")} lang={lang} className={`jost relative font-bold! leading-[1.14] text-white tb:font-medium! tb:text-[76px] dt:text-[84px] min-[1600px]:text-[100px] ${lang === "bn" ? "text-[min(calc((100vw-1.75rem)/8),64px)]" : "text-[42px]"}`} />
              <div className="mx-auto mt-8 flex max-w-md justify-center gap-3">
                {freeHref ?? courseHref ? (
                  <Link href={(freeHref ?? courseHref)!} className="btn-light h-[50px] flex-1 gap-2! whitespace-nowrap px-3! max-tb:text-[15px] tb:px-5!">
                    {freeHref ? <Icon name="play" className="h-4 w-4" /> : null}
                    {t(freeHref ? "public.home.freeLesson" : "public.home.seeCourse")}
                  </Link>
                ) : null}
                <Link href="#lab" className={`${courseHref ? "btn-ghost" : "btn-light"} h-[50px] flex-1 whitespace-nowrap px-3! max-tb:text-[15px] tb:px-5!`}>
                  {t("public.lab.name")}
                </Link>
                {courseHref ? null : (
                  <Link href="/about" className="btn-ghost h-[50px] flex-1 whitespace-nowrap px-3! max-tb:text-[15px] tb:px-5!">
                    {t("public.home.aboutUs")}
                  </Link>
                )}
              </div>
            </>
          }
          sentences={lead.hero.map((text, k) => ({ text, size: sentenceSize(text), cue: k === lead.hero.length - 1 }))}
          video={
            <div className="flex flex-col gap-9">
              <IntroVideo
                intro={intro}
                fallbackHref={courseHref ?? "/courses"}
                t={t}
                wrapClassName="mx-auto w-full transition-[width] duration-700 ease-[cubic-bezier(.22,1,.36,1)] dt:relative dt:left-1/2 dt:mx-0 dt:w-[min(52rem,100%,calc((100svh-300px)*16/9))] dt:-translate-x-1/2"
                wrapPlayingClassName="dt:w-[min(72rem,80vw,calc((100svh-300px)*16/9))]!"
                backdrop={false}
                className="video-glow w-full [&:fullscreen]:aspect-auto [&:fullscreen]:rounded-none"
              />
              <div className="story-after flex gap-3 dt:justify-center dt:gap-4">
                <Link href={courseHref ?? "/courses"} className="btn-light h-[50px] min-w-0 flex-1 justify-center gap-2 px-3! dt:flex-none dt:px-8!">
                  <span className="whitespace-nowrap">{t("home.hero.cta")}</span>
                  <Icon name="arrowRight" className="h-4 w-4 max-[400px]:hidden" />
                </Link>
                <Link href="#method" className="btn-steel h-[50px] min-w-0 flex-1 px-3! dt:flex-none dt:px-8!">
                  {t("home.hero.method")}
                </Link>
              </div>
            </div>
          }
          scrollLabel={t("home.hero.scroll")}
          skipLabel={t("home.hero.skip")}
        />
        {/* A screen of its own: the graph is centred below the header and sized to fit the height, so it is never cut off or tucked under the header. */}
        <div className="graph-backdrop px-page relative flex items-center justify-center pb-0 pt-20 tb:min-h-svh tb:pb-8 tb:pt-24">
          <ThinkingGraph labels={graph} />
        </div>
        <FitText text={t("brand.name")} className="jost relative mx-auto px-3 pb-5 leading-[0.8] text-white dt:w-[min(44rem,56%)]" />
      </section>

      <Lab
        index={next()}
        cases={LAB_CASES[lang]}
        lang={lang}
        doneHref={freeHref ?? courseHref ?? "/register"}
        text={{
          name: t("public.lab.name"),
          meta: t("public.lab.meta"),
          title: t("public.lab.title"),
          lead: t("public.lab.lead"),
          jobs: t("public.lab.jobs"),
          prompt: t("home.hero.promptLabel"),
          partsLabel: t("public.lab.partsLabel"),
          parts: { role: t("home.demo.role"), ctx: t("home.demo.context"), task: t("home.demo.task"), fmt: t("home.demo.format") },
          answer: t("public.lab.answer"),
          said: t("public.lab.said"),
          point: t("public.lab.point"),
          none: t("public.lab.none"),
          left: t("public.lab.left"),
          sample: t("public.lab.sample"),
          done: t(freeHref ? "public.lab.doneFree" : courseHref ? "public.lab.doneCourse" : "public.lab.doneAccount"),
        }}
      />

      <section aria-label={t("home.sec.belief")} className="px-page py-28">
        <Head index={next()} title={t("home.sec.belief")} note={t("home.sec.beliefMeta")} />
        <RevealWords text={lead.rest || t("home.belief")} className="jost t-quote mt-14 max-w-[70rem] [--dim:rgb(255_255_255/0.16)]" />
      </section>

      {course && outline.modules.length > 0 ? (
        <Curriculum index={next()} outline={outline} slug={course.slug} lead={t(isSignature(course.slug) ? "public.sense.lead" : "public.outline.lead")} lang={lang} t={t} />
      ) : null}

      <section id="method" aria-labelledby="method-title" className="bg-paper px-page pb-24 pt-28 text-slate-950">
        <Head index={next()} title={t("home.sec.method")} note={t("home.sec.methodMeta")} tone="light" />
        <TitleRow id="method-title" title={t("home.method.title")} lead={t("home.method.lead")} tone="light" />
        <StackCards className="mt-12 flex flex-col gap-6">
          {CARD_TONES.map((tone, k) => {
            const i = k + 1;
            return (
              <article key={i} className={`sticky flex min-h-[460px] flex-col gap-7 p-7 dt:h-[480px] dt:flex-row ${tone.card}`} style={{ top: `${76 + k * 26}px` }}>
                <div className="flex flex-1 flex-col justify-between gap-10">
                  <p className="label">
                    {n2(i)} / {n2(CARD_TONES.length)} : {tk(`home.method.${i}.tag`)}
                  </p>
                  <div>
                    <h3 className="jost text-[40px] leading-[1.2]! tb:text-[52px] dt:text-[68px]">{tk(`home.method.${i}.title`)}</h3>
                    <p className={`mt-5 max-w-[420px] text-[17px] leading-[1.55] ${tone.body}`}>{tk(`home.method.${i}.body`)}</p>
                  </div>
                </div>
                <div className={`flex min-h-[260px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[radial-gradient(rgba(255,255,255,.16)_1px,transparent_1px)] bg-[size:22px_22px] p-4 tb:p-10 ${tone.shot}`}>
                  <div className="w-full max-w-md text-white">
                    <StepVisual step={i} t={t} />
                  </div>
                </div>
              </article>
            );
          })}
        </StackCards>
      </section>

      <section aria-labelledby="who-title" className="py-28">
        <div className="px-page">
          <Head index={next()} title={t("home.sec.who")} note={course ? t("home.sec.whoMeta") : undefined} />
          <TitleRow id="who-title" title={t("home.who.title")} lead={t("home.who.lead")} />
        </div>
        <DragRail label={t("home.who.title")} className="mt-12 px-page">
          <ul className="flex w-max gap-5 pr-5">
            {PROFESSIONS.map((code, k) => (
              <li key={code} className="w-[270px] tb:w-[340px]">
                <div className={`relative flex aspect-[0.8] flex-col justify-between overflow-hidden rounded-[20px] p-6 ${k % 3 === 0 ? "bg-brand-600" : k % 3 === 1 ? "bg-steel" : "bg-[#172033]"}`}>
                  <span aria-hidden="true" className="label absolute right-5 top-5 text-white/40">{code}</span>
                  <ProfessionArt index={k} className="-mx-2 mt-4 w-[calc(100%+1rem)]" />
                  <span className="block bg-white p-4 text-[15px] leading-snug text-slate-950 shadow-[0_20px_40px_rgba(1,9,22,.3)]">
                    <span className="label mb-2 block text-brand-600">{t("home.hero.promptLabel")}</span>
                    {tk(`home.who.${k + 1}.task`)}
                  </span>
                </div>
                <h3 className="jost mt-5 text-[28px] leading-[1.15]!">{tk(`home.who.${k + 1}`)}</h3>
              </li>
            ))}
          </ul>
        </DragRail>
      </section>

      {course?.instructorName ? <Teacher index={next()} course={course} t={t} /> : null}

      {course && courseHref ? (
        <section id="tuition" aria-labelledby="tuition-title" className="bg-paper px-page py-28 text-slate-950">
          <Head index={next()} title={t("home.sec.tuition")} tone="light" />
          <h2 id="tuition-title" className="jost t-h2 mt-12 max-w-4xl">
            {t("home.tuition.title")}
          </h2>
          <div className={`mt-12 grid gap-5 ${course.priceBdt > 0 ? "dt:grid-cols-3" : "dt:grid-cols-2"}`}>
            {plans(course, outline, { courseHref, freeHref }, lang, t).map((p) => (
              <Plan key={p.label} {...p} />
            ))}
          </div>
        </section>
      ) : (
        <p className="px-page pb-28 text-lg text-white/80">{t("home.noCourse")}</p>
      )}

      <section id="faq" aria-labelledby="faq-title" className={`bg-paper px-page pb-28 text-slate-950 ${course ? "pt-4" : "pt-28"}`}>
        <Head index={next()} title={t("home.sec.faq")} tone="light" />
        <div className="mt-12 flex flex-col gap-12 dt:flex-row dt:gap-5">
          <h2 id="faq-title" className="jost t-faq dt:flex-[5]">
            {t("home.faq.title")}
          </h2>
          <div className="dt:flex-[7]">
            <Faq t={t} />
          </div>
        </div>
      </section>

      <section aria-labelledby="apply-title" className="bg-brand-600 px-page py-28">
        <Head index={next()} title={t("nav.register")} tone="blue" />
        <div className="mt-12 flex flex-col gap-10 dt:flex-row dt:items-end dt:justify-between">
          <h2 id="apply-title" className="jost t-faq">
            {t(freeHref ? "home.cta.title" : "public.course.buyPlain")}
          </h2>
          <Link href={freeHref ?? "/register"} className="flex h-[60px] w-full items-center justify-between gap-6 bg-white px-6 text-lg font-medium text-brand-600 transition-colors hover:bg-slate-50 dt:w-[420px]">
            {t(freeHref ? "public.home.startFree" : "home.cta.submit")}
            <Icon name="arrowRight" className="h-5 w-5" />
          </Link>
        </div>
      </section>
    </main>
  );
}

/** What it costs, told with what this course really has. A free course needs no word about paying. */
function plans(course: CourseDetail, outline: CourseOutline, href: { courseHref: string; freeHref: string | null }, lang: "bn" | "en", t: (key: MessageKey) => string): PlanProps[] {
  const n = (v: number) => formatNumber(v, lang);
  const paid = course.priceBdt > 0;
  const freeCount = outline.free.length;
  const own = outline.practiceCount > 0 ? t("public.plan.practice").replace("{n}", n(outline.practiceCount)) : course.quizCount > 0 ? t("public.plan.quizzes").replace("{n}", n(course.quizCount)) : null;
  const start: PlanProps = {
    label: t("home.tuition.startLabel"),
    big: t("home.tuition.free"),
    items: href.freeHref ? [freeCount === 1 ? t("public.plan.f1one") : t("public.plan.f1").replace("{n}", n(freeCount)), t("public.plan.f2"), t("public.plan.f3")] : [t("home.tuition.f1"), t("home.tuition.f2"), t("home.tuition.f3")],
    href: href.freeHref ?? "/register",
    cta: href.freeHref ? t("public.home.freeLesson") : t("nav.register"),
  };
  const full: PlanProps = {
    highlight: true,
    label: t("home.tuition.fullLabel"),
    badge: paid ? t("home.tuition.oneTime") : undefined,
    big: paid ? formatBdt(course.priceBdt, lang) : t("home.tuition.free"),
    items: [
      t("public.plan.size").replace("{m}", n(outline.modules.length)).replace("{l}", n(outline.lessonCount)),
      ...(own ? [own] : []),
      t("home.tuition.i3"),
      t("home.tuition.i4"),
      t("home.tuition.i5"),
    ],
    href: href.courseHref,
    cta: t("home.tuition.enroll"),
  };
  const paying: PlanProps = {
    label: t("home.tuition.payLabel"),
    big: t("home.tuition.payBig"),
    bigSmall: true,
    items: [t("home.tuition.coupon"), t("home.tuition.p2"), t("home.tuition.p3")],
    href: "/refund",
    cta: t("nav.refund"),
  };
  return paid ? [start, full, paying] : [start, full];
}
