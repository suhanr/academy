import { Fragment } from "react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CommonSenseStack, type StackLabels } from "@/components/art/CommonSenseStack";
import { HeroBackdrop } from "@/components/art/HeroBackdrop";
import { HeroVortex } from "@/components/art/HeroVortex";
import { HeroField } from "@/components/art/HeroField";
import { HeroMotion } from "@/components/art/HeroMotion";
import { ProfessionArt } from "@/components/art/ProfessionArt";
import { TeacherArt } from "@/components/art/TeacherArt";
import { Faq } from "@/components/Faq";
import { CountUp } from "@/components/home/CountUp";
import { DragRail } from "@/components/home/DragRail";
import { FitText } from "@/components/home/FitText";
import { HeroStory } from "@/components/home/HeroStory";
import { VideoCard } from "@/components/home/VideoCard";
import { VoiceTabs } from "@/components/home/VoiceTabs";
import { RevealWords } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatNumber, formatTotalDuration } from "@/lib/format";
import { getLang, getT, type Lang, type MessageKey } from "@/lib/i18n";
import { getFeaturedCourse } from "@/server/home/featured";
import { getHeroVideo } from "@/server/media/service";
import { getSetting } from "@/server/settings/service";

// Codes for the profession cards, in the style of a course catalogue.
const PROFESSIONS = ["STU\\101", "JOB\\102", "GOV\\103", "BNK\\104", "BCS\\105", "MED\\106", "RES\\107", "ENT\\108"] as const;

// Method cards: navy, steel, blue, white, stacked as you scroll.
const CARD_TONES = [
  { card: "bg-ink text-white", body: "text-white/75", shot: "bg-brand-600" },
  { card: "bg-steel text-white", body: "text-white/75", shot: "bg-ink" },
  { card: "bg-brand-600 text-white", body: "text-white/85", shot: "bg-ink" },
  { card: "bg-white text-slate-950", body: "text-[#3f4654]", shot: "bg-brand-600" },
] as const;

const isMedia = (v: string | null | undefined): v is string => !!v && v.startsWith("/media/");

export default async function HomePage() {
  const lang = await getLang();
  const t = getT(lang);
  const tk = (key: string) => t(key as MessageKey);
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const [course, heroVideo, heroImage] = await Promise.all([getFeaturedCourse(), getSetting("hero.video"), getSetting("hero.image")]);
  const video = await getHeroVideo(heroVideo);
  const playerLabels = {
    play: t("home.hero.play"),
    pause: t("video.pause"),
    mute: t("video.mute"),
    unmute: t("video.unmute"),
    fullscreen: t("video.fullscreen"),
    close: t("video.close"),
    seek: t("video.seek"),
    speed: t("video.speed"),
    back: t("video.back"),
    forward: t("video.forward"),
    expand: t("video.expand"),
    shrink: t("video.shrink"),
    more: t("video.more"),
  };
  const n = (v: number) => formatNumber(v, lang);
  const n2 = (v: number) => new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }).format(v);
  // The lead, one sentence at a time, for the phone story. A sentence ends at । . ? or ! (a closing brace or quote may follow).
  const leadSentences = t("home.hero.lead")
    .split(/(?<=[।.?!]\}?["”']?)\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const sentenceSize = (x: string) => {
    const len = x.replace(/[{}]/g, "").length;
    return len < 70 ? "text-[26px] leading-[1.5] tb:text-[34px]" : len < 130 ? "text-[22px] leading-[1.6] tb:text-[30px]" : "text-[19px] leading-[1.65] tb:text-[27px]";
  };
  const courseHref = course ? `/courses/${course.slug}` : "/courses";
  const stack: StackLabels = {
    base: t("home.scene.base"),
    mid: t("home.scene.mid"),
    top: t("home.scene.top"),
    step1: t("home.scene.step1"),
    step2: t("home.scene.step2"),
    n1: n2(1),
    n2: n2(2),
    tags: [t("home.scene.tag1"), t("home.scene.tag2"), t("home.scene.tag3")],
  };

  // The hero picture is the motion graphic. The thumbnail the owner picks in /admin/settings shows on the video card.
  const photo = isMedia(heroImage) ? heroImage : null;
  const portrait = isMedia(course?.instructorImage) ? course.instructorImage : null;

  const modules = (course?.modules ?? []).filter((m) => m.lessons.length > 0);
  const hours = course ? course.totalDurationSec / 3600 : 0;
  const stats = course
    ? [
        { value: course.lessonCount, text: t("home.numbers.lessons") },
        { value: modules.length, text: t("home.numbers.modules") },
        hours >= 1 ? { value: Math.round(hours), text: t("home.numbers.hours") } : { value: Math.round(course.totalDurationSec / 60), text: t("home.numbers.minutes") },
        { value: course.quizCount, text: t("home.numbers.quizzes") },
      ].filter((s) => s.value > 0)
    : [];

  return (
    <main className="bg-ink text-white">
      {/* ---------- Hero ---------- */}
      <section className="hero-ground relative hidden flex-col overflow-hidden pb-5 pt-[78px] dt:flex dt:min-h-[max(100svh,860px)] dt:pb-0 dt:pt-0">
        {/* Desktop only: the motion picture is the right-hand panel. Phones and tablets use a plain gradient. */}
        <div className="absolute inset-0 hidden overflow-hidden dt:inset-auto dt:right-0 dt:top-0 dt:block dt:h-[92%] dt:w-[72%]">
          <div className="photo-in absolute inset-0">
            <HeroMotion calm />
          </div>
        </div>
        {/* Shades: blue from the left, night from the bottom. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,#0e67d8_30%,#0e67d800_46%)] dt:block" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(#01091600_80%,#01091699_92%,#010916_100%)] dt:block" />

        {/* Slow animated backdrop in the site's blue, white and black: drifting light, a beam, a moving grid floor. */}
        <div className="hidden dt:block">
          <HeroBackdrop />
        </div>
        {/* Desktop: a faint twisting vortex of strands, dots and comets, in blue and white. Phones and tablets show only the plain blue-to-night gradient of the section. */}
        <div className="absolute inset-0 hidden dt:block">
          <HeroVortex />
        </div>
        {/* Desktop: a light dark gradient (the site's night colour) behind the text column so the words stand out. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 hidden w-[68%] bg-[linear-gradient(90deg,rgb(1_9_22/0.82)_0%,rgb(1_9_22/0.64)_45%,transparent_100%)] dt:block" />

        {/* Motion over the whole hero, behind the text. */}
        <div className="hidden dt:block">
          <HeroField />
        </div>

        {/* Desktop: the three-step picture, fitted to the box right of the text and above the video card. Kept light so the text stays the focus. */}
        <div aria-hidden="true" className="pointer-events-none absolute left-[58%] right-page top-[12%] hidden h-[44%] opacity-75 dt:block">
          <CommonSenseStack labels={stack} variant="wide" idPrefix="hsw" />
        </div>

        <div className="relative mt-12 flex flex-col gap-6 px-page tb:mt-20 dt:static dt:mb-16 dt:ml-[var(--gutter)] dt:mt-0 dt:w-[min(52rem,62%)] dt:gap-7 dt:px-0 dt:pt-[max(170px,18svh)]">
          <Letters text={t("home.hero.h1")} lang={lang} className={`jost relative font-bold! leading-[1.14] text-white tb:font-medium! tb:text-[76px] dt:text-[64px] min-[1320px]:text-[72px] min-[1600px]:text-[84px] ${lang === "bn" ? "text-[min(calc((100vw-1.75rem)/8),64px)]" : "text-[42px]"}`} />
          <p className="lift-in relative max-w-[44rem] text-base leading-[1.75] text-white/85 tb:text-[17px] dt:max-w-[38rem]" style={{ animationDelay: ".5s" }}>
            <Rich text={t("home.hero.lead")} />
          </p>

          {/* Desktop: a standard 16:9 card in the lower right. It is solid: the thumbnail from /admin/settings fills it,
              or the blue motion picture when there is none. */}
          {/* Playing: the box grows to the middle of the hero (60% of its height), and the "bigger view" button takes it to 82%. Both stay within the screen width. */}
          <VideoCard
              video={video}
              fallbackHref={courseHref}
              title={t("home.hero.videoTitle")}
              labels={playerLabels}
              wrapClassName="lift-in w-full dt:absolute dt:bottom-6 dt:right-page dt:z-10 dt:aspect-video dt:h-[38%] dt:min-h-[220px] dt:w-auto dt:transition-[right,bottom,height] dt:duration-700 dt:ease-[cubic-bezier(.22,1,.36,1)]"
              wrapPlayingClassName="dt:bottom-[calc(50%-min(30svh,21vw))]! dt:right-[calc(50%-min(53.33svh,37.33vw))]! dt:h-[min(60svh,42vw)]!"
              wrapBigClassName="dt:bottom-[calc(50%-min(41svh,25.5vw))]! dt:right-[calc(50%-min(72.89svh,45.33vw))]! dt:h-[min(82svh,51vw)]!"
              wrapStyle={{ animationDelay: ".9s" }}
              className="video-glow aspect-video w-full dt:h-full dt:aspect-auto [&:fullscreen]:aspect-auto [&:fullscreen]:rounded-none"
              poster={
                <div className="absolute inset-0">
                  {photo ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo} alt="" className="h-full w-full object-cover" />
                      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(transparent_55%,rgb(1_9_22/0.65))]" />
                    </>
                  ) : (
                    <div className="absolute inset-0"><HeroMotion mini /></div>
                  )}
                  {/* The phone card carries a small "Introduction" label; the desktop card has none. */}
                  <p className="label absolute bottom-4 left-4 right-4 flex justify-between text-white/85 dt:hidden">
                    <span className="whitespace-nowrap">{t("home.hero.watch")}</span>
                  </p>
                </div>
              }
            />

          <div className="lift-in relative flex flex-wrap gap-3 tb:gap-x-9" style={{ animationDelay: ".65s" }}>
            <Link href={courseHref} className="btn-light h-[50px] min-w-0 flex-1 justify-center gap-2 px-3! tb:h-auto tb:flex-none tb:px-5!">
              <span className="whitespace-nowrap">{t("home.hero.cta")}</span>
              <Icon name="arrowRight" className="h-4 w-4 max-[400px]:hidden" />
            </Link>
            <Link href={course ? "#method" : "/about"} className="btn-steel h-[50px] min-w-0 flex-1 px-3! tb:h-auto tb:flex-none tb:px-5!">
              {t("home.hero.method")}
            </Link>
          </div>
        </div>

        <p aria-hidden="true" className="jost relative mb-[22px] ml-[calc(var(--gutter)-0.375rem)] mt-auto hidden select-none text-[124px] leading-[0.8] text-white dt:block">
          {t("brand.name")}
        </p>
      </section>

      {/* Phones and tablets: the hero told as a story while you scroll (the desktop hero above is hidden here). */}
      <section className="bg-ink dt:hidden">
        <HeroStory
          headline={<Letters text={t("home.hero.h1")} lang={lang} className={`jost relative font-bold! leading-[1.14] text-white tb:font-medium! tb:text-[76px] ${lang === "bn" ? "text-[min(calc((100vw-1.75rem)/8),64px)]" : "text-[42px]"}`} />}
          sentences={leadSentences.map((text, k) => ({ text, size: sentenceSize(text), cue: k === leadSentences.length - 1 }))}
          video={
            <div className="flex flex-col gap-9">
              <VideoCard
                video={video}
                fallbackHref={courseHref}
                title={t("home.hero.videoTitle")}
                labels={playerLabels}
                className="video-glow w-full [&:fullscreen]:aspect-auto [&:fullscreen]:rounded-none"
                poster={
                  <div className="absolute inset-0">
                    {photo ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo} alt="" className="h-full w-full object-cover" />
                        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(transparent_55%,rgb(1_9_22/0.65))]" />
                      </>
                    ) : (
                      <div className="absolute inset-0"><HeroMotion mini /></div>
                    )}
                    <p className="label absolute bottom-3 left-4 right-4 flex justify-between text-white/85">
                      <span className="whitespace-nowrap">{t("home.hero.watch")}</span>
                    </p>
                  </div>
                }
              />
              <div className="flex gap-3">
                <Link href={courseHref} className="btn-light h-[50px] min-w-0 flex-1 justify-center gap-2 px-3!">
                  <span className="whitespace-nowrap">{t("home.hero.cta")}</span>
                  <Icon name="arrowRight" className="h-4 w-4 max-[400px]:hidden" />
                </Link>
                <Link href={course ? "#method" : "/about"} className="btn-steel h-[50px] min-w-0 flex-1 px-3!">
                  {t("home.hero.method")}
                </Link>
              </div>
            </div>
          }
          scrollLabel={t("home.hero.scroll")}
          skipLabel={t("home.hero.skip")}
        />
        <div className="px-page pb-5 pt-14">
          <CommonSenseStack labels={stack} variant="inline" idPrefix="hsi" />
        </div>
        <FitText text={t("brand.name")} className="jost relative px-3 pb-5 leading-[0.8] text-white" />
      </section>

      {/* ---------- 01 Manifesto ---------- */}
      <section aria-label={t("home.sec.belief")} className="px-page pb-[220px] pt-[200px]">
        <Head index="01" title={t("home.sec.belief")} note={t("home.sec.beliefMeta")} />
        <RevealWords text={t("home.belief")} className="jost t-word mt-24 max-w-[86rem] [--dim:rgb(255_255_255/0.16)]" />
      </section>

      {course ? (
        <>
          {/* ---------- 02 Curriculum ---------- */}
          {modules.length > 0 ? (
            <section aria-labelledby="curriculum-title" className="px-page pb-[200px]">
              <Head index="02" title={t("home.sec.curriculum")} note={`${n(modules.length)} ${t("home.numbers.modules")}`} />
              <TitleRow id="curriculum-title" title={t("home.curriculum.title")} lead={t("home.curriculum.lead")} />
              <ol className="mt-[72px] border-b border-white/16">
                {modules.map((m, k) => {
                  const secs = m.lessons.reduce((s, l) => s + (l.durationSec ?? 0), 0);
                  const length = secs > 0 ? formatTotalDuration(secs, lang) : `${n(m.lessons.length)} ${t("home.curriculum.lessons")}`;
                  return (
                    <li key={m.id} className="border-t border-white/16">
                      <Link href={courseHref} className="c-row relative flex items-center gap-4 py-6 tb:px-5">
                        <span className="label hidden w-[150px] shrink-0 text-white/70 tb:block">MOD\{n2(k + 1)}</span>
                        <span className="c-title jost t-row flex-1">{m.title}</span>
                        <span className="label hidden w-[160px] shrink-0 text-right text-white/70 tb:block">{length}</span>
                        <span className="shrink-0 text-right text-[15px] font-medium tb:w-[100px]">[ {t("home.curriculum.view")} ]</span>
                        <span aria-hidden="true" className="c-preview pointer-events-none absolute right-[300px] top-1/2 z-10 hidden h-[325px] w-[260px] flex-col justify-between overflow-hidden rounded-[20px] bg-brand-600 p-5 shadow-[0_30px_60px_rgba(0,0,0,.45)] dt:flex">
                          <span className="label flex justify-between text-white/80">
                            <span>MOD\{n2(k + 1)}</span>
                            <span>{length}</span>
                          </span>
                          <span className="space-y-2">
                            {m.lessons.slice(0, 5).map((l, i) => (
                              <span key={l.id} className="flex gap-3 border-t border-white/30 pt-2 text-sm leading-snug">
                                <span className="label pt-0.5 text-white/70">{n2(i + 1)}</span>
                                <span className="line-clamp-2">{l.title}</span>
                              </span>
                            ))}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}

          {/* ---------- 03 Method ---------- */}
          <section id="method" aria-labelledby="method-title" className="bg-paper px-page pb-[120px] pt-[160px] text-slate-950">
            <Head index="03" title={t("home.sec.method")} note={t("home.sec.methodMeta")} tone="light" />
            <TitleRow id="method-title" title={t("home.method.title")} lead={t("home.method.lead")} tone="light" />
            <div className="mt-[72px] flex flex-col gap-6">
              {[1, 2, 3, 4].map((i, k) => {
                const tone = CARD_TONES[k]!;
                return (
                  <article key={i} className={`sticky flex min-h-[560px] flex-col gap-7 p-7 dt:h-[600px] dt:flex-row ${tone.card}`} style={{ top: `${24 + k * 28}px` }}>
                    <div className="flex flex-1 flex-col justify-between gap-10">
                      <p className="label">
                        {n2(i)} / {n2(4)} : {tk(`home.method.${i}.tag`)}
                      </p>
                      <div>
                        <h3 className="jost t-card">{tk(`home.method.${i}.title`)}</h3>
                        <p className={`mt-6 max-w-[420px] text-[17px] leading-[1.55] ${tone.body}`}>{tk(`home.method.${i}.body`)}</p>
                      </div>
                    </div>
                    <div className={`flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[radial-gradient(rgba(255,255,255,.16)_1px,transparent_1px)] bg-[size:22px_22px] p-4 tb:p-12 ${tone.shot}`}>
                      <div className="w-full max-w-md text-white">
                        <StepVisual step={i} t={t} />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* ---------- 04 Outcomes ---------- */}
          {stats.length > 0 ? (
            <section aria-labelledby="numbers-title" className="bg-paper px-page pb-[200px] pt-20 text-slate-950">
              <Head index="04" title={t("home.sec.numbers")} tone="light" />
              <h2 id="numbers-title" className="jost t-h2 mt-16 max-w-4xl">
                {t("home.numbers.title")}
              </h2>
              <div className="mt-16 flex flex-col gap-10 dt:flex-row dt:items-start dt:gap-5">
                <dl className="border-b border-[rgb(1_9_22/0.16)] dt:flex-[7]">
                  {stats.map((s, k) => (
                    <div key={s.text} className="flex items-end gap-6 border-t border-[rgb(1_9_22/0.16)] py-6">
                      <dt className="sr-only">{s.text}</dt>
                      <dd className={`jost t-count ${k === 1 ? "text-brand-600" : "text-slate-950"}`}>
                        <CountUp value={s.value} locale={locale} />
                      </dd>
                      <span className="flex-1" />
                      <dd aria-hidden="true" className="w-[160px] text-[17px] leading-[1.4] text-[#3f4654] tb:w-[220px]">
                        {s.text}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="relative h-[420px] overflow-hidden rounded-[20px] tb:h-[560px] dt:flex-[5]">
                  {portrait ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={portrait} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <CertificateArt title={course.title} t={t} />
                  )}
                </div>
              </div>
            </section>
          ) : null}

          {/* ---------- 05 Who it is for ---------- */}
          <section aria-labelledby="who-title" className="py-[200px]">
            <div className="px-page">
              <Head index="05" title={t("home.sec.who")} note={t("home.sec.whoMeta")} />
              <TitleRow id="who-title" title={t("home.who.title")} lead={t("home.who.lead")} />
            </div>
            <DragRail label={t("home.who.title")} className="mt-[72px] px-page">
              <ul className="flex w-max gap-5 pr-5">
                {PROFESSIONS.map((code, k) => (
                  <li key={code} className="w-[300px] tb:w-[400px]">
                    <div className={`relative flex aspect-[0.8] flex-col justify-between overflow-hidden rounded-[20px] p-6 ${k % 3 === 0 ? "bg-brand-600" : k % 3 === 1 ? "bg-steel" : "bg-[#172033]"}`}>
                      <span aria-hidden="true" className="label absolute right-5 top-5 text-white/40">{code}</span>
                      <ProfessionArt index={k} className="-mx-2 mt-4 w-[calc(100%+1rem)]" />
                      <span className="block bg-white p-4 text-[15px] leading-snug text-slate-950 shadow-[0_20px_40px_rgba(1,9,22,.3)]">
                        <span className="label mb-2 block text-brand-600">{t("home.hero.promptLabel")}</span>
                        {tk(`home.who.${k + 1}.task`)}
                      </span>
                    </div>
                    <div className="mt-5 flex items-center gap-3">
                      <span className="label inline-flex h-[26px] items-center border border-white/50 px-2 text-[11px]">{code}</span>
                      <span className="label text-[11px] text-white/70">
                        {n2(k + 1)} / {n2(PROFESSIONS.length)}
                      </span>
                    </div>
                    <h3 className="jost mt-4 text-[30px] leading-none">{tk(`home.who.${k + 1}`)}</h3>
                  </li>
                ))}
              </ul>
            </DragRail>
            <p className="label mt-10 px-page text-white/70">[ {t("home.who.drag")} ] →</p>
          </section>

          {/* ---------- 06 Instructor ---------- */}
          {course.instructorName ? (
            <section aria-labelledby="instructor-title" className="px-page pb-[200px]">
              <Head index="06" title={t("home.sec.instructor")} />
              <div className="mt-16 grid gap-5 tb:grid-cols-2 dt:grid-cols-4">
                <div className="portrait relative aspect-[0.75] overflow-hidden rounded-[20px] bg-brand-600">
                  {portrait ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={portrait} alt={course.instructorName} className="h-full w-full object-cover" />
                  ) : (
                    <TeacherArt initial={course.instructorName.trim().charAt(0)} />
                  )}
                </div>
                <div className="flex flex-col justify-end gap-6 dt:col-span-3 dt:pl-10">
                  <div>
                    <p className="label text-sky">{course.instructorTitle || t("home.sec.instructor")}</p>
                    <h2 id="instructor-title" className="jost t-h2 mt-4">
                      {course.instructorName}
                    </h2>
                  </div>
                  {course.instructorBio ? <p className="max-w-2xl text-[17px] leading-[1.55] text-white/75">{course.instructorBio}</p> : null}
                </div>
              </div>
            </section>
          ) : null}

          {/* ---------- 07 Prompts ---------- */}
          <section aria-label={t("home.sec.voices")} className="bg-brand-600 px-page pb-[120px] pt-[140px]">
            <Head index="07" title={t("home.sec.voices")} note={t("home.voices.role")} tone="blue" />
            <div className="mt-16">
              <VoiceTabs
                voices={[1, 2, 3].map((i) => ({ tab: tk(`home.voice.${i}.tab`), quote: tk(`home.voice.${i}.quote`) }))}
                role={t("home.voices.role")}
                prev={t("home.voices.prev")}
                next={t("home.voices.next")}
                locale={locale}
              />
            </div>
          </section>

          {/* ---------- 08 Tuition ---------- */}
          <section id="tuition" aria-labelledby="tuition-title" className="bg-paper px-page pb-40 pt-[200px] text-slate-950">
            <Head index="08" title={t("home.sec.tuition")} tone="light" />
            <h2 id="tuition-title" className="jost t-h2 mt-16 max-w-4xl">
              {t("home.tuition.title")}
            </h2>
            <div className="mt-16 grid gap-5 dt:grid-cols-3">
              <Plan
                label={t("home.tuition.startLabel")}
                big={t("home.tuition.free")}
                items={[t("home.tuition.f1"), t("home.tuition.f2"), t("home.tuition.f3")]}
                href="/register"
                cta={t("nav.register")}
              />
              <Plan
                highlight
                label={t("home.tuition.fullLabel")}
                badge={t("home.tuition.oneTime")}
                big={course.priceBdt > 0 ? formatBdt(course.priceBdt, lang) : t("home.tuition.free")}
                items={[1, 2, 3, 4, 5].map((i) => tk(`home.tuition.i${i}`))}
                href={courseHref}
                cta={t("home.tuition.enroll")}
              />
              <Plan
                label={t("home.tuition.payLabel")}
                big={t("home.tuition.payBig")}
                bigSmall
                items={[t("home.tuition.coupon"), t("home.tuition.p2"), t("home.tuition.p3")]}
                href="/refund"
                cta={t("nav.refund")}
              />
            </div>
          </section>
        </>
      ) : (
        <p className="px-page pb-40 text-lg text-white/80">{t("home.noCourse")}</p>
      )}

      {/* ---------- FAQ ---------- */}
      <section id="faq" aria-labelledby="faq-title" className="bg-paper px-page pb-[200px] pt-10 text-slate-950">
        <Head index={course ? "09" : "02"} title={t("home.sec.faq")} tone="light" />
        <div className="mt-16 flex flex-col gap-16 dt:flex-row dt:gap-5">
          <div className="flex flex-col gap-10 dt:flex-[5]">
            <h2 id="faq-title" className="jost t-faq">
              {t("home.faq.title")}
            </h2>
            <div className="max-w-[420px] bg-ink p-6 text-white">
              <p className="label text-white/60">{t("home.faq.unsure")}</p>
              <p className="mt-4 text-lg font-medium leading-snug">{t("home.faq.unsureBody")}</p>
              <Link href="/faq" className="btn-steel mt-8">
                {t("home.faq.more")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            </div>
          </div>
          <div className="dt:flex-[7]">
            <Faq t={t} />
          </div>
        </div>
      </section>

      {/* ---------- Apply ---------- */}
      <section aria-labelledby="apply-title" className="bg-brand-600 px-page py-[140px]">
        <Head index={course ? "10" : "03"} title={t("nav.register")} tone="blue" />
        <div className="mt-16 flex flex-col gap-16 dt:flex-row dt:gap-5">
          <div className="dt:flex-1">
            <h2 id="apply-title" className="jost t-faq">
              {t("home.cta.title")}
            </h2>
            <p className="mt-6 max-w-lg text-[17px] leading-[1.55] text-white/85">{t("home.cta.body")}</p>
          </div>
          {/* Carries the name and email over to the registration form, which then asks for a password. */}
          <form action="/register" method="get" className="grid content-start gap-x-5 gap-y-8 tb:grid-cols-2 dt:flex-1">
            <Line id="apply-name" name="name" label={t("auth.name")} autoComplete="name" />
            <Line id="apply-email" name="email" type="email" label={t("auth.email")} autoComplete="email" />
            <button type="submit" className="flex h-[52px] cursor-pointer items-center justify-between bg-white px-5 font-medium text-brand-600 transition-colors hover:bg-slate-50 tb:col-span-2">
              {t("home.cta.submit")}
              <Icon name="arrowRight" className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

/** The running head of a chapter: \index, the name dimmed, and a bracketed note on the right. */
function Head({ index, title, note, tone = "dark" }: { index: string; title: string; note?: string; tone?: "dark" | "light" | "blue" }) {
  const cls = tone === "light" ? "on-light text-slate-950" : tone === "blue" ? "on-blue text-white" : "text-white";
  const dim = tone === "light" ? "text-[#3f4654]" : "opacity-70";
  return (
    <div className={`sec-head label ${cls}`}>
      <span className="flex gap-4">
        <span>\{index}</span>
        <span className={dim}>{title}</span>
      </span>
      {note ? <span className={`${dim} hidden text-right tb:inline`}>[ {note} ]</span> : null}
    </div>
  );
}

function TitleRow({ id, title, lead, tone = "dark" }: { id: string; title: string; lead: string; tone?: "dark" | "light" }) {
  return (
    <div className="flex flex-col gap-6 pt-16 dt:flex-row dt:items-end dt:justify-between">
      <h2 id={id} className={`jost t-h2 max-w-5xl ${tone === "light" ? "text-slate-950" : "text-white"}`}>
        {title}
      </h2>
      <p className={`max-w-[440px] text-[17px] leading-[1.55] ${tone === "light" ? "text-[#3f4654]" : "text-white/75"}`}>{lead}</p>
    </div>
  );
}

/**
 * The hero headline arrives letter by letter out of a blur. Bangla goes word by word, because
 * splitting it into code points would pull its conjuncts and vowel signs apart.
 */
// Copy with light markup: "\n" starts a new line, {braces} mark the words to stress.
type Word = { w: string; em: boolean; tail?: string };
function toLines(text: string): Word[][] {
  return text.split("\n").map((line) => {
    const words: Word[] = [];
    line.split(/(\{[^}]*\})/).forEach((part) => {
      const em = part.startsWith("{") && part.endsWith("}");
      const text = em ? part.slice(1, -1) : part;
      // Punctuation right after a stressed word ("{…},") stays glued to it: no space, no line break.
      const m = !em && words.length > 0 ? /^([,.;:!?।]+)/.exec(text) : null;
      if (m) words[words.length - 1].tail = m[1];
      (m ? text.slice(m[1].length) : text).split(/\s+/).filter(Boolean).forEach((w) => words.push({ w, em }));
    });
    return words;
  });
}
const plain = (text: string) => text.replace(/[{}]/g, "").replace(/\s*\n\s*/g, " ");

function Letters({ text, lang, className }: { text: string; lang: Lang; className: string }) {
  let i = 0;
  let wi = 0;
  return (
    <h1 className={className} aria-label={plain(text)}>
      {toLines(text).map((words, li) => (
        <span key={li} aria-hidden="true" className={`block ${lang === "bn" ? "whitespace-nowrap" : ""}`}>
          {words.map(({ w, em, tail }, k) => {
            const n = wi++;
            const joined = em && words[k + 1]?.em; // keep the underline unbroken between two stressed words
            return (
              <Fragment key={k}>
                <span className="whitespace-nowrap">
                <span className={`inline-block whitespace-nowrap ${em ? "em-line font-bold" : ""}`}>
                  {lang === "bn" ? (
                    <span className="letter" style={{ animationDelay: `${0.1 + n * 0.09}s` }}>
                      {w}
                      {joined ? "\u00a0" : null}
                    </span>
                  ) : (
                    <>
                      {[...w].map((ch, ci) => (
                        <span key={ci} className="letter" style={{ animationDelay: `${0.1 + i++ * 0.025}s` }}>
                          {ch}
                        </span>
                      ))}
                      {joined ? "\u00a0" : null}
                    </>
                  )}
                </span>
                {tail ? <span className="letter">{tail}</span> : null}
                </span>
                {k < words.length - 1 && !joined ? " " : null}
              </Fragment>
            );
          })}
        </span>
      ))}
    </h1>
  );
}

/** Running text with the {stressed} parts in bold white. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\{[^}]*\})/).map((part, k) =>
        part.startsWith("{") && part.endsWith("}") ? (
          <strong key={k} className="font-semibold text-white">
            {part.slice(1, -1)}
          </strong>
        ) : (
          <span key={k}>{part}</span>
        ),
      )}
    </>
  );
}

function Plan({ label, badge, big, bigSmall = false, items, href, cta, highlight = false }: { label: string; badge?: string; big: string; bigSmall?: boolean; items: string[]; href: string; cta: string; highlight?: boolean }) {
  const rule = highlight ? "border-white/40" : "border-[rgb(1_9_22/0.14)]";
  return (
    <div className={`flex flex-col gap-7 p-7 ${highlight ? "bg-brand-600 text-white" : "bg-white text-slate-950"}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="label">{label}</p>
        {badge ? <span className={`label px-2 py-[3px] ${highlight ? "bg-white text-brand-600" : "bg-paper"}`}>{badge}</span> : null}
      </div>
      <p className={`jost ${bigSmall ? "text-[40px] leading-[0.95]" : "t-plan"}`}>{big}</p>
      <ul className={`flex-1 border-b ${rule}`}>
        {items.map((it) => (
          <li key={it} className={`flex gap-3 border-t py-3 text-[15px] leading-snug ${rule} ${highlight ? "text-white" : "text-[#3f4654]"}`}>
            <Icon name="check" className={`mt-0.5 h-4 w-4 shrink-0 ${highlight ? "text-white" : "text-brand-600"}`} />
            {it}
          </li>
        ))}
      </ul>
      <Link href={href} className={`flex h-[46px] items-center justify-between px-5 font-medium transition-colors ${highlight ? "bg-white text-brand-600 hover:bg-slate-50" : "bg-ink text-white hover:bg-slate-800"}`}>
        {cta}
        <Icon name="arrowRight" className="h-4 w-4" />
      </Link>
    </div>
  );
}

function Line({ id, name, label, type = "text", autoComplete }: { id: string; name: string; label: string; type?: "text" | "email"; autoComplete: string }) {
  return (
    <div>
      <label htmlFor={id} className="label block text-[11px] text-white/80">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        required
        maxLength={254}
        autoComplete={autoComplete}
        className="mt-2 block h-11 w-full rounded-none border-0 border-b border-white/70 bg-transparent px-0 text-[17px] text-white outline-none transition-colors focus:border-white"
      />
    </div>
  );
}

function CertificateArt({ title, t }: { title: string; t: (key: MessageKey) => string }) {
  return (
    <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center p-8">
      <HeroMotion mini />
      <div className="m-float relative w-full max-w-sm" style={{ "--dur": "9s" } as React.CSSProperties}>
        <div className="rotate-[-3deg] bg-white p-7 text-slate-950 shadow-[0_30px_60px_rgba(1,9,22,.35)]">
          <div className="flex items-center justify-between">
            <span className="flex h-8 w-8 items-center justify-center bg-[rgb(114,114,114)] font-[family-name:var(--font-display)] text-xl text-white">\</span>
            <span className="label text-[#3f4654]">{t("verify.title")}</span>
          </div>
          <p className="jost mt-10 text-3xl leading-none">{title}</p>
          <p className="mt-6 border-t border-[rgb(1_9_22/0.14)] pt-3 text-sm text-[#3f4654]">{t("home.numbers.cert")}</p>
          {/* The seal: a slowly turning ring around a tick */}
          <svg viewBox="-40 -40 80 80" className="absolute -bottom-8 -right-6 h-24 w-24">
            <g className="m-spin" style={{ "--dur": "36s" } as React.CSSProperties}>
              <circle r="36" fill="none" stroke="#0d6adc" strokeWidth="2" strokeDasharray="3 5" />
            </g>
            <circle r="27" fill="#0d6adc" />
            <path d="M-11 0 L-3 8 L12 -9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}

/** Small product-like illustrations for the four method steps. Content comes from i18n; nothing here is live data. */
function StepVisual({ step, t }: { step: number; t: (key: MessageKey) => string }): ReactNode {
  const panel = "w-full p-3 text-sm tb:p-5";
  if (step === 1) {
    const rows = [
      { w: "a1" as const, p: 94 },
      { w: "a2" as const, p: 4 },
      { w: "a3" as const, p: 2 },
    ];
    return (
      <div className={`${panel} bg-ink/40 ring-1 ring-white/15`}>
        <p className="label text-white/60">next-token</p>
        <p className="mt-3 text-xl">
          {t("home.demo.q")} <span className="caret text-brand-200" />
        </p>
        <ul className="mt-5 space-y-2.5">
          {rows.map((r) => (
            <li key={r.w} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3">
              <span>{t(`home.demo.${r.w}`)}</span>
              <span className="h-2 bg-white/15">
                <span className="block h-full bg-white" style={{ width: `${r.p}%` }} />
              </span>
              <span className="label text-right text-white/60">{r.p}%</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (step === 2) {
    const parts = ["role", "context", "task", "format"] as const;
    return (
      <div className={`${panel} space-y-2`}>
        {parts.map((p, i) => (
          <div key={p} className="grid grid-cols-[4.5rem_1fr] gap-3 tb:grid-cols-[5.5rem_1fr] bg-white/[0.08] px-3 py-2.5" style={{ marginLeft: `${i * 0.5}rem` }}>
            <span className="label pt-0.5 text-sky">{t(`home.demo.${p}`)}</span>
            <span>{t(`home.demo.${p}Text` as MessageKey)}</span>
          </div>
        ))}
      </div>
    );
  }
  if (step === 3) {
    const lines = [
      { k: "check1" as const, ok: true },
      { k: "check2" as const, ok: false },
      { k: "check3" as const, ok: true },
    ];
    return (
      <div className={`${panel} space-y-2 bg-white text-slate-900`}>
        {lines.map((l) => (
          <div key={l.k} className={`flex items-start justify-between gap-3 px-3 py-2.5 ${l.ok ? "bg-paper" : "bg-amber-50 ring-1 ring-amber-300"}`}>
            <span>{t(`home.demo.${l.k}`)}</span>
            <span className={`label shrink-0 ${l.ok ? "text-brand-700" : "text-amber-700"}`}>{l.ok ? t("home.demo.ok") : t("home.demo.flag")}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={`${panel} space-y-2`}>
      {(["apply1", "apply2", "apply3"] as const).map((k) => (
        <div key={k} className="flex items-center gap-3 bg-white px-3 py-3 text-slate-950">
          <span className="flex h-6 w-6 items-center justify-center bg-brand-600 text-white">
            <Icon name="check" className="h-3.5 w-3.5" />
          </span>
          {t(`home.demo.${k}`)}
        </div>
      ))}
    </div>
  );
}
