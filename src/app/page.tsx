import Link from "next/link";
import { Faq } from "@/components/Faq";
import { HeroStage } from "@/components/home/HeroStage";
import { RevealWords, SectionRule, SectionTitle } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatNumber, formatTotalDuration } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { parseYouTubeId, youTubeEmbedUrl } from "@/lib/youtube";
import { getFeaturedCourse } from "@/server/home/featured";
import { getSetting } from "@/server/settings/service";

// Codes for the profession ledger, in the style of a course catalogue.
const PROFESSIONS = [
  { code: "STU\\101", n: 1 },
  { code: "JOB\\102", n: 2 },
  { code: "GOV\\103", n: 3 },
  { code: "BNK\\104", n: 4 },
  { code: "BCS\\105", n: 5 },
  { code: "MED\\106", n: 6 },
  { code: "RES\\107", n: 7 },
  { code: "ENT\\108", n: 8 },
] as const;

const wrap = "mx-auto max-w-[90rem] px-4 sm:px-6";

export default async function HomePage() {
  const lang = await getLang();
  const t = getT(lang);
  const [course, heroVideo, heroImage] = await Promise.all([getFeaturedCourse(), getSetting("hero.videoUrl"), getSetting("hero.image")]);
  const videoId = parseYouTubeId(heroVideo);
  const n = (v: number) => formatNumber(v, lang);
  const courseHref = course ? `/courses/${course.slug}` : "/courses";
  const duration = course ? formatTotalDuration(course.totalDurationSec, lang) : "";
  const tk = (key: string) => t(key as MessageKey);

  const meta = [
    course && course.lessonCount > 0 ? `${n(course.lessonCount)} ${t("home.hero.lessons")}` : null,
    duration ? `${duration} ${t("home.hero.video")}` : null,
    t("home.hero.lang"),
  ].filter((m): m is string => m !== null);

  const steps = [1, 2, 3, 4].map((i) => ({ i, title: tk(`home.method.${i}.title`), body: tk(`home.method.${i}.body`) }));
  const stepTone = [
    "bg-ink text-white",
    "bg-slate-700 text-white",
    "bg-brand-600 text-white",
    "bg-white text-slate-950 border border-slate-200",
  ];

  return (
    <main>
      {/* ---------- Hero: the blue field ---------- */}
      <HeroStage className="field relative flex min-h-[calc(100svh-3.5rem)] flex-col overflow-hidden">
        {heroImage.startsWith("/media/") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={heroImage} alt="" className="parallax-root absolute inset-0 -z-10 h-full w-full object-cover opacity-45 mix-blend-luminosity" style={{ "--shift": "120px" } as React.CSSProperties} />
        ) : null}
        {/* A horizon of light, drawn in CSS: it breathes slowly and leans with the pointer. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" style={{ transform: "translate3d(calc(var(--px) * -18px), calc(var(--py) * -10px), 0)", transition: "transform 0.3s ease-out" }}>
          <div className="breathe absolute bottom-[14%] left-1/2 h-[38%] w-[150%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(255,255,255,0.55),rgba(133,179,244,0.25)_45%,transparent_75%)] blur-2xl" />
          <div className="absolute bottom-[22%] left-1/2 h-[16%] w-[95%] -translate-x-1/2 rounded-[50%] border border-white/25" />
          <div className="absolute bottom-[17%] left-1/2 h-[26%] w-[120%] -translate-x-1/2 rounded-[50%] border border-white/10" />
        </div>

        <div className={`${wrap} w-full pt-6`}>
          <ul className="mono press grid grid-cols-1 gap-1 text-white/80 sm:grid-cols-3">
            {meta.map((m, i) => (
              <li key={m} className={i === 1 ? "sm:text-center" : i === 2 ? "sm:text-right" : ""}>
                / {m}
              </li>
            ))}
          </ul>
        </div>

        <div className={`${wrap} grid w-full flex-1 items-end gap-10 pb-8 pt-14 lg:grid-cols-[8fr_5fr] lg:pt-6`}>
          <div className="max-w-4xl">
            <h1 className="display press text-[2.5rem] sm:text-6xl lg:text-[4.4rem] 2xl:text-[5.2rem]">{t("home.hero.title")}</h1>
            <p className="rise d2 mt-7 max-w-xl text-[1.02rem] leading-relaxed text-white/90">{t("home.hero.subtitle")}</p>
            <div className="rise d3 mt-8 flex flex-wrap gap-2.5">
              <Link href={courseHref} className="btn-light">
                {t("home.hero.cta")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
              <Link href="/about" className="btn-glass">
                {t("home.hero.about")}
              </Link>
            </div>
          </div>

          <div className="rise d4 w-full justify-self-end lg:max-w-[30rem]" style={{ transform: "translate3d(calc(var(--px) * 10px), calc(var(--py) * 8px), 0)", transition: "transform 0.3s ease-out" }}>
            <div className="overflow-hidden rounded-md bg-ink shadow-lift ring-1 ring-white/20">
              <div className="relative aspect-video">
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
                  <div className="absolute inset-0 flex flex-col justify-between bg-[radial-gradient(30rem_16rem_at_80%_0%,rgba(13,106,220,0.55),transparent),#010916] p-5">
                    <p className="mono text-brand-300">{t("home.hero.promptLabel")}</p>
                    <p className="text-lg leading-snug text-white sm:text-xl">
                      <span className="typed caret">{t("home.hero.prompt")}</span>
                    </p>
                    <span className="flex h-11 w-11 items-center justify-center self-end rounded-full bg-brand-600 text-white">
                      <Icon name="arrowRight" className="h-5 w-5 -rotate-90" />
                    </span>
                  </div>
                )}
              </div>
              <p className="mono flex items-center justify-between px-4 py-2.5 text-slate-400">
                <span>{t("home.hero.watch")}</span>
                <span className="inline-flex items-center gap-1.5 text-white">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-400" />
                  {course ? course.title : t("brand.name")}
                </span>
              </p>
            </div>
          </div>
        </div>

        <p aria-hidden="true" className="pointer-events-none select-none overflow-hidden whitespace-nowrap px-3 font-[family-name:var(--font-display)] text-[15vw] uppercase leading-[0.8] tracking-[-0.045em] text-white sm:px-5 2xl:text-[14vw]">
          {t("brand.name")}
        </p>
      </HeroStage>

      {/* ---------- Belief + who it is for: the night chapter ---------- */}
      <section aria-labelledby="who-title" className="stage">
        <div className={`${wrap} pb-24 pt-24`}>
          <SectionRule index="01" label={t("home.sec.belief")} meta={t("home.sec.beliefMeta")} tone="dark" />
          <RevealWords text={t("home.belief")} className="display mt-14 max-w-6xl text-[2rem] leading-[1.15] sm:text-5xl lg:text-[3.6rem]" />

          <div className="mt-32">
            <SectionRule index="02" label={t("home.sec.who")} meta={t("home.sec.whoMeta")} tone="dark" />
            <SectionTitle id="who-title" title={t("home.who.title")} lead={t("home.who.lead")} tone="dark" />
            <ul className="mt-12 border-t border-white/15">
              {PROFESSIONS.map((p) => (
                <li key={p.code} className="group relative overflow-hidden border-b border-white/15">
                  <span aria-hidden="true" className="absolute inset-0 origin-left scale-x-0 bg-brand-600 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-x-100" />
                  <div className="relative grid grid-cols-[4.5rem_1fr] items-center gap-x-4 gap-y-1 px-1 py-5 sm:grid-cols-[8rem_1fr_1fr] sm:px-3">
                    <span className="mono text-slate-500 transition-colors group-hover:text-white/80">{p.code}</span>
                    <span className="display text-2xl transition-transform duration-500 group-hover:translate-x-2 sm:text-4xl">{tk(`home.who.${p.n}`)}</span>
                    <span className="col-start-2 text-sm text-slate-400 transition-colors group-hover:text-white sm:col-start-3 sm:text-right">{tk(`home.who.${p.n}.task`)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ---------- Method: four stacked panels that pile up as you scroll ---------- */}
      <section id="method" aria-labelledby="method-title" className="bg-paper">
        <div className={`${wrap} pb-24 pt-24`}>
          <SectionRule index="03" label={t("home.sec.method")} meta={t("home.sec.methodMeta")} />
          <SectionTitle id="method-title" title={t("home.method.title")} lead={t("home.method.lead")} />
          <ol className="mt-14">
            {steps.map((s, idx) => (
              <li key={s.i} className="sticky pb-4" style={{ top: `${4.5 + idx * 1.25}rem` }}>
                <div className={`grid min-h-[26rem] overflow-hidden rounded-md lg:grid-cols-2 ${stepTone[idx]}`}>
                  <div className="flex flex-col justify-between gap-10 p-6 sm:p-9">
                    <p className="mono opacity-70">
                      {String(s.i).padStart(2, "0")} / 04
                    </p>
                    <div>
                      <h3 className="display text-4xl sm:text-5xl">{s.title}</h3>
                      <p className="mt-5 max-w-md opacity-80">{s.body}</p>
                    </div>
                  </div>
                  <div className="flex items-center p-4 sm:p-6">
                    <StepVisual step={s.i} t={t} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {course ? (
        <>
          {/* ---------- Numbers + curriculum: blocks on the night ground ---------- */}
          <section aria-labelledby="numbers-title" className="stage">
            <div className={`${wrap} pb-24 pt-24`}>
              <SectionRule index="04" label={t("home.sec.numbers")} meta={course.title} tone="dark" />
              <SectionTitle id="numbers-title" title={t("home.numbers.title")} tone="dark" />
              <div className="mt-12 grid auto-rows-[minmax(11rem,auto)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Block className="bg-white text-slate-950 lg:row-span-2" big={n(course.lessonCount)} label={t("home.numbers.lessons")} />
                <Block className="bg-brand-600 text-white" big={n(course.modules.length)} label={t("home.numbers.modules")} />
                {duration ? (
                  <Block className="guides border border-white/15 bg-white/[0.03] text-white" big={duration} label={t("home.numbers.duration")} small={duration.length > 6} />
                ) : (
                  <Block className="guides border border-white/15 bg-white/[0.03] text-white" icon="calendar" label={t("home.numbers.live")} />
                )}
                {course.quizCount > 0 ? <Block className="bg-slate-700 text-white" big={n(course.quizCount)} label={t("home.numbers.quizzes")} /> : <Block className="bg-slate-700 text-white" icon="users" label={t("home.tuition.i4")} />}
                <Block className="border border-white/15 text-white lg:col-span-2" icon="award" label={t("home.numbers.cert")} />
                <Block className="bg-brand-950 text-white" icon={duration ? "calendar" : "users"} label={duration ? t("home.numbers.live") : t("home.tuition.i4")} />
              </div>

              {course.modules.length > 0 ? (
                <div id="curriculum" className="mt-32">
                  <SectionRule index="05" label={t("home.sec.curriculum")} meta={`${n(course.modules.length)} ${t("home.numbers.modules")}`} tone="dark" />
                  <SectionTitle title={t("home.curriculum.title")} tone="dark" />
                  <div className="mt-12 border-t border-white/15">
                    {course.modules.map((m, i) => (
                      <details key={m.id} className="group border-b border-white/15" open={i === 0}>
                        <summary className="grid grid-cols-[6rem_1fr_auto] items-start gap-4 py-6 sm:grid-cols-[14rem_1fr_auto]">
                          <span className="mono pt-2 text-slate-500">
                            {t("home.curriculum.module")} {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="display text-2xl transition-colors group-hover:text-brand-300 sm:text-3xl">{m.title}</span>
                          <span className="mono pt-2 text-slate-400">
                            {n(m.lessons.length)} {t("home.curriculum.lessons")}
                          </span>
                        </summary>
                        <ol className="grid gap-px pb-7 sm:ml-[15rem]">
                          {m.lessons.map((l) => (
                            <li key={l.id} className="flex items-center justify-between gap-4 bg-white/[0.04] px-4 py-3 text-sm text-slate-300">
                              <span className="flex items-center gap-3">
                                <Icon name="play" className="h-3.5 w-3.5 text-brand-400" />
                                {l.title}
                              </span>
                              {l.durationSec ? <span className="mono text-slate-500">{formatTotalDuration(l.durationSec, lang)}</span> : null}
                            </li>
                          ))}
                        </ol>
                      </details>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          {/* ---------- Instructor ---------- */}
          {course.instructorName ? (
            <section aria-labelledby="instructor-title" className="bg-paper">
              <div className={`${wrap} pb-24 pt-24`}>
                <SectionRule index="06" label={t("home.sec.instructor")} meta={course.instructorTitle || undefined} />
                <div className="mt-12 grid items-end gap-10 lg:grid-cols-[2fr_3fr]">
                  <div className="unmask relative aspect-[4/5] overflow-hidden rounded-md bg-ink">
                    {course.instructorImage.startsWith("/media/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={course.instructorImage} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center font-[family-name:var(--font-display)] text-[12rem] text-brand-600">
                        {course.instructorName.trim().charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="mono absolute bottom-3 left-3 bg-white px-2 py-1 text-slate-950">{course.instructorTitle || t("home.sec.instructor")}</span>
                  </div>
                  <div>
                    <h2 id="instructor-title" className="display text-5xl sm:text-7xl">
                      {course.instructorName}
                    </h2>
                    {course.instructorBio ? <p className="mt-6 max-w-xl whitespace-pre-line text-lg leading-relaxed text-slate-700">{course.instructorBio}</p> : null}
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {/* ---------- Tuition: one plan on the blue field ---------- */}
          <section aria-labelledby="tuition-title" className="field">
            <div className={`${wrap} pb-24 pt-24`}>
              <SectionRule index="07" label={t("home.sec.tuition")} meta={t("home.tuition.oneTime")} tone="blue" />
              <div className="mt-12 grid items-start gap-10 lg:grid-cols-2">
                <div>
                  <h2 id="tuition-title" className="display unmask text-5xl sm:text-6xl lg:text-7xl">
                    {t("home.tuition.title")}
                  </h2>
                  <p className="mt-6 max-w-md text-white/85">{t("home.tuition.coupon")}</p>
                </div>
                <div className="rounded-md bg-ink p-6 text-white shadow-lift sm:p-8">
                  <div className="flex items-start justify-between gap-4 border-b border-white/15 pb-5">
                    <p className="display text-2xl">{course.title} ]</p>
                    <span className="mono text-slate-500">{t("home.tuition.oneTime")}</span>
                  </div>
                  <ul className="space-y-2.5 py-6 text-sm text-slate-300">
                    {["i1", course.quizCount > 0 ? "i2" : null, "i3", "i4", "i5"]
                      .filter((k): k is string => k !== null)
                      .map((k) => (
                        <li key={k} className="flex items-center gap-3">
                          <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                          {tk(`home.tuition.${k}`)}
                        </li>
                      ))}
                  </ul>
                  <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/15 pt-6">
                    <p className="font-[family-name:var(--font-display)] text-5xl tracking-tight">{course.priceBdt === 0 ? t("home.tuition.free") : formatBdt(course.priceBdt, lang)}</p>
                    <Link href={courseHref} className="btn-light">
                      {t("home.tuition.enroll")}
                      <Icon name="arrowRight" className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : (
        <p className={`${wrap} py-16 text-lg text-slate-700`}>{t("home.noCourse")}</p>
      )}

      {/* ---------- FAQ ---------- */}
      <section id="faq" aria-labelledby="faq-title" className="bg-paper">
        <div className={`${wrap} pb-24 pt-24`}>
          <SectionRule index="08" label={t("home.sec.faq")} />
          <div className="mt-12 grid gap-10 lg:grid-cols-[2fr_3fr]">
            <div>
              <h2 id="faq-title" className="display unmask text-5xl sm:text-7xl">
                {t("home.faq.title")}
              </h2>
              <Link href="/faq" className="btn-ink mt-8">
                {t("home.faq.more")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            </div>
            <Faq t={t} />
          </div>
        </div>
      </section>

      {/* ---------- Closing call ---------- */}
      <section className="field overflow-hidden">
        <div className={`${wrap} grid items-end gap-10 py-24 lg:grid-cols-[3fr_2fr]`}>
          <div>
            <h2 className="display unmask text-5xl sm:text-7xl lg:text-8xl">{t("home.cta.title")}</h2>
            <p className="mt-6 max-w-lg text-lg text-white/85">{t("home.cta.body")}</p>
          </div>
          <div className="flex flex-wrap gap-2.5 lg:justify-end">
            <Link href="/register" className="btn-light">
              {t("nav.register")}
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
            <Link href={courseHref} className="btn-glass">
              {t("home.hero.cta")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

function Block({ className, big, label, icon, small = false }: { className: string; big?: string; label: string; icon?: "award" | "users" | "calendar"; small?: boolean }) {
  return (
    <div className={`unmask sheen flex flex-col justify-between gap-6 rounded-sm p-5 ${className}`}>
      {big ? (
        <p className={`font-[family-name:var(--font-display)] leading-none tracking-tight ${small ? "text-4xl sm:text-5xl" : "text-6xl sm:text-7xl"}`}>{big}</p>
      ) : (
        <span className="brackets self-start">
          <Icon name={icon ?? "award"} className="h-6 w-6" />
        </span>
      )}
      <p className="display text-lg sm:text-xl">{label} ]</p>
    </div>
  );
}

/** Small product-like illustrations for the four method steps. Content comes from i18n; nothing here is live data. */
function StepVisual({ step, t }: { step: number; t: (key: MessageKey) => string }) {
  const panel = "w-full rounded-sm p-5 text-sm";
  if (step === 1) {
    const rows = [
      { w: "a1" as const, p: 94 },
      { w: "a2" as const, p: 4 },
      { w: "a3" as const, p: 2 },
    ];
    return (
      <div className={`${panel} bg-white/[0.06] ring-1 ring-white/10`}>
        <p className="mono text-slate-400">next-token</p>
        <p className="mt-3 text-xl">
          {t("home.demo.q")} <span className="caret text-brand-300" />
        </p>
        <ul className="mt-5 space-y-2.5">
          {rows.map((r) => (
            <li key={r.w} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3">
              <span>{t(`home.demo.${r.w}`)}</span>
              <span className="h-2 bg-white/10">
                <span className="block h-full bg-brand-500" style={{ width: `${r.p}%` }} />
              </span>
              <span className="mono text-right text-slate-400">{r.p}%</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (step === 2) {
    const parts = ["role", "context", "task", "format"] as const;
    return (
      <div className={`${panel} space-y-2 bg-ink/40 ring-1 ring-white/10`}>
        {parts.map((p, i) => (
          <div key={p} className="grid grid-cols-[5.5rem_1fr] gap-3 rounded-sm bg-white/[0.07] px-3 py-2.5" style={{ marginLeft: `${i * 0.75}rem` }}>
            <span className="mono pt-0.5 text-brand-200">{t(`home.demo.${p}`)}</span>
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
          <div key={l.k} className={`flex items-start justify-between gap-3 rounded-sm px-3 py-2.5 ${l.ok ? "bg-slate-50" : "bg-amber-50 ring-1 ring-amber-300"}`}>
            <span>{t(`home.demo.${l.k}`)}</span>
            <span className={`mono shrink-0 ${l.ok ? "text-brand-700" : "text-amber-700"}`}>{l.ok ? t("home.demo.ok") : t("home.demo.flag")}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={`${panel} space-y-2 bg-paper`}>
      {(["apply1", "apply2", "apply3"] as const).map((k) => (
        <div key={k} className="flex items-center gap-3 rounded-sm bg-white px-3 py-3 ring-1 ring-slate-200">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white">
            <Icon name="check" className="h-3.5 w-3.5" />
          </span>
          {t(`home.demo.${k}`)}
        </div>
      ))}
    </div>
  );
}
