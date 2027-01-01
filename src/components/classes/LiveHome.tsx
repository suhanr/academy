import Link from "next/link";
import { HeroVortex } from "@/components/art/HeroVortex";
import { TeacherArt } from "@/components/art/TeacherArt";
import { slotSeats, slotStart } from "@/components/classes/SlotPicker";
import { Syllabus } from "@/components/classes/Syllabus";
import { ContactLines } from "@/components/ContactLines";
import { Faq } from "@/components/Faq";
import { Lab } from "@/components/home/Lab";
import { LAB_CASES } from "@/components/home/lab-cases";
import { Letters } from "@/components/home/Letters";
import { Professions } from "@/components/home/Professions";
import { Head, TitleRow } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT, type Lang, type MessageKey } from "@/lib/i18n";
import { clockOf, DAY_MIN, dayName, inWeekOrder } from "@/lib/schedule";
import { getPublishedLiveCourse } from "@/server/classes/course";
import { listOpenSlots, type PublicSlot } from "@/server/classes/slots";
import { getContact } from "@/server/settings/contact";

type T = (key: MessageKey) => string;
const admitHref = (slot?: PublicSlot) => (slot ? `/admission?slot=${encodeURIComponent(slot.id)}` : "/admission");

/** The days of a slot, large; days that share a clock time share one line under them. */
function Days({ slot, lang, className = "" }: { slot: PublicSlot; lang: Lang; className?: string }) {
  const times = inWeekOrder(slot.weekly);
  const same = new Set(times.map((w) => w % DAY_MIN)).size === 1;
  return (
    <span className={className}>
      <span className="jost block text-[26px] leading-[1.3]! tb:text-[30px]">{times.map((w) => dayName(Math.floor(w / DAY_MIN), lang)).join(lang === "bn" ? " ও " : " & ")}</span>
      <span className="mt-0.5 block text-[18px] font-medium">{same ? clockOf(times[0], lang) : times.map((w) => clockOf(w, lang)).join(", ")}</span>
    </span>
  );
}

/** The public front page of the live classes: what is taught, when, for how much, and the way in. */
export async function LiveHome() {
  const lang = await getLang();
  const t: T = getT(lang);
  const [course, contact] = await Promise.all([getPublishedLiveCourse(), getContact()]);
  const slots = course ? await listOpenSlots(course.id) : [];
  const n = (v: number) => formatNumber(v, lang);
  const lines = (text: string) => text.split("\n").map((x) => x.trim()).filter(Boolean);
  const modules = course?.modules.filter((m) => m.topics.length > 0) ?? [];
  // Said only when it is true of every slot.
  const perWeek = new Set(slots.map((s) => s.weekly.length)).size === 1 ? slots[0].weekly.length : null;
  const facts = course
    ? [fill(t("class.home.factClasses"), { n: n(course.classCount) }), ...(perWeek ? [fill(t("class.home.factWeek"), { n: n(perWeek) })] : []), t("class.home.factMeet"), t("class.home.factLang")]
    : [];
  const fee = course ? (course.priceBdt > 0 ? formatBdt(course.priceBdt, lang) : t("home.tuition.free")) : "";
  // The ones with a free seat first; the hero has room for four.
  const onBoard = [...slots.filter((s) => s.seatsLeft > 0), ...slots.filter((s) => s.seatsLeft === 0)].slice(0, 4);
  const anySeat = slots.some((s) => s.seatsLeft > 0);
  let chapter = 0;
  const next = () => String(++chapter).padStart(2, "0");

  return (
    <main className="bg-ink text-white">
      <section id="hero" className="relative isolate overflow-hidden bg-[linear-gradient(#0a4a9e_0%,#07306a_55%,#010916_100%)] px-page pb-16 pt-28 tb:pb-24 tb:pt-36">
        <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-60 [mask-image:linear-gradient(#000_30%,transparent_85%)]">
          <HeroVortex />
        </div>
        <div className="grid items-end gap-12 dt:grid-cols-[7fr_5fr] dt:gap-16">
          <div className="max-dt:text-center">
            <Letters text={t("class.hero.title")} lang={lang} className={`jost font-bold! leading-[1.14] tb:font-medium! tb:text-[76px] min-[1600px]:text-[96px] ${lang === "bn" ? "text-[min(calc((100vw-1.75rem)/8),64px)]" : "text-[42px]"}`} />
            <p className="mt-7 max-w-xl text-[19px] leading-[1.6] text-white/90 max-dt:mx-auto tb:text-[21px]">{course?.summary || t("class.site.tagline")}</p>
            <div className="mt-8 flex gap-3 max-dt:justify-center">
              <Link href="/admission" className="btn-light h-[54px] whitespace-nowrap">
                {t("class.cta.admit")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
              <Link href="#syllabus" className="btn-ghost h-[54px] whitespace-nowrap">{t("class.home.seeSyllabus")}</Link>
            </div>
          </div>
          {slots.length > 0 ? (
            <div className="bg-white text-slate-950 shadow-[0_30px_60px_rgba(1,9,22,.35)]">
              <div className="flex items-baseline justify-between gap-4 bg-brand-600 px-5 py-4 text-white tb:px-6">
                <h2 className="text-[20px] font-medium">{t("class.home.board")}</h2>
                <span className="text-[16px] text-white/85">{t("class.home.zone")}</span>
              </div>
              <ul>
                {onBoard.map((s) => (
                  <li key={s.id} className="border-t border-slate-950/12 first:border-t-0">
                    <Link href={s.seatsLeft > 0 ? admitHref(s) : "#slots"} className="group flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-brand-50 tb:px-6">
                      <Days slot={s} lang={lang} />
                      <span className={`flex items-center gap-3 whitespace-nowrap text-right text-[16px] font-medium ${s.seatsLeft > 0 ? "text-brand-700" : "text-slate-600"}`}>
                        {slotSeats(s, lang, t)}
                        <Icon name="arrowRight" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {facts.length > 0 ? (
          <ul className="mt-14 grid border-t border-white/20 text-[18px] font-medium tb:grid-cols-4 tb:text-[20px]">
            {facts.map((x) => (
              <li key={x} className="border-b border-white/20 py-4 tb:border-b-0 tb:pr-6">{x}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {course ? (
        <>
          <section id="how" aria-labelledby="how-title" className="scroll-mt-16 bg-paper px-page pb-24 pt-20 text-slate-950 tb:pt-28">
            <Head index={next()} title={t("class.site.how")} tone="light" />
            <TitleRow id="how-title" title={t("class.how.title")} lead={t("class.how.lead")} tone="light" />
            <ol className="mt-14 grid gap-px bg-slate-950/15 tb:grid-cols-2 dt:grid-cols-4">
              {(["before", "during", "after", "then"] as const).map((k) => (
                <li key={k} className="flex flex-col gap-4 bg-paper py-7 tb:p-7 tb:first:pl-0 dt:min-h-[320px]">
                  <p className="text-[17px] font-medium text-brand-700">{t(`class.how.${k}.when`)}</p>
                  <h3 className="jost text-[28px] leading-[1.3]! dt:mt-auto dt:text-[32px]">{t(`class.how.${k}.title`)}</h3>
                  <p className="text-[17px] leading-[1.6] text-[#3f4654]">{t(`class.how.${k}.body`)}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="syllabus" aria-labelledby="syllabus-title" className="scroll-mt-10 px-page pb-28 pt-24">
            <Head index={next()} title={t("class.site.syllabus")} note={fill(t("class.home.size"), { m: n(modules.length), c: n(course.classCount) })} />
            <TitleRow id="syllabus-title" title={t("class.home.syllabusTitle")} lead={course.description} />
            <Syllabus modules={modules} lang={lang} t={t} />
            {course.outcomes ? (
              <div className="mt-16 grid gap-10 dt:grid-cols-[8fr_4fr] dt:gap-16">
                <div>
                  <h3 className="text-[26px] font-medium">{t("class.home.outcomes")}</h3>
                  <ul className="mt-5 border-b border-white/16">
                    {lines(course.outcomes).map((x) => (
                      <li key={x} className="flex gap-4 border-t border-white/16 py-4 text-[18px] leading-[1.55]">
                        <Icon name="check" className="mt-1.5 h-4 w-4 text-sky" />
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
                {course.requirements ? (
                  <div>
                    <h3 className="text-[26px] font-medium">{t("class.home.needs")}</h3>
                    <ul className="mt-5 space-y-3 text-[18px] leading-[1.55] text-white/85">
                      {lines(course.requirements).map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          <section id="slots" aria-labelledby="slots-title" className="scroll-mt-10 bg-paper px-page pb-28 pt-24 text-slate-950">
            <Head index={next()} title={t("class.site.slots")} tone="light" />
            <TitleRow id="slots-title" title={t("class.home.slotsTitle")} lead={t("class.home.slotsLead")} tone="light" />
            {slots.length === 0 ? (
              <div className="mt-12 max-w-2xl space-y-4 text-[19px] leading-relaxed">
                <p>{t("class.home.noSlots")}</p>
                <ContactLines contact={contact} t={t} />
              </div>
            ) : (
              <ul className="mt-12 border-b border-slate-950/16">
                {slots.map((s) => (
                  <li key={s.id} className="grid items-center gap-x-8 gap-y-4 border-t border-slate-950/16 py-6 dt:grid-cols-[4fr_4fr_2fr_auto]">
                    <Days slot={s} lang={lang} />
                    <p className="text-[17px] leading-[1.5] text-[#3f4654]">
                      <span className="block font-medium text-slate-950">{s.name}</span>
                      {slotStart(s, lang, t)}
                    </p>
                    <p className={`text-[18px] font-medium ${s.seatsLeft > 0 ? "text-brand-700" : "text-slate-600"}`}>{slotSeats(s, lang, t)}</p>
                    {s.seatsLeft > 0 ? (
                      <Link href={admitHref(s)} className="btn-gloss h-[50px] justify-between">
                        {t("class.home.take")}
                        <Icon name="arrowRight" className="h-4 w-4" />
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <div className="space-y-5 px-page py-20 text-[19px] leading-relaxed">
          <p>{t("class.home.soonPublic")}</p>
          <ContactLines contact={contact} t={t} />
        </div>
      )}

      <Lab
        index={next()}
        cases={LAB_CASES[lang]}
        lang={lang}
        doneHref="/admission"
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
          done: t("class.home.labDone"),
        }}
      />

      <Professions index={next()} note={t("home.sec.whoMeta")} lead={t("class.home.whoLead")} t={t} />

      {course?.instructorName ? (
        <section aria-labelledby="teacher-title" className="px-page pb-28">
          <Head index={next()} title={t("home.sec.instructor")} />
          <div className="mt-10 grid items-end gap-8 tb:grid-cols-[2fr_3fr] dt:gap-14">
            <div className="relative aspect-[0.8] max-w-[460px] overflow-hidden rounded-[20px] bg-brand-600">
              {course.instructorImage.startsWith("/media/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={course.instructorImage} alt={course.instructorName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                <TeacherArt initial={course.instructorName.trim().charAt(0)} />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[18px] font-medium text-sky">{course.instructorTitle || t("home.sec.instructor")}</p>
              <h2 id="teacher-title" className="jost mt-3 break-words text-[44px] dt:text-[72px]">{course.instructorName}</h2>
              {course.instructorBio ? <p className="mt-6 max-w-xl whitespace-pre-line break-words text-[18px] leading-[1.65] text-white/80">{course.instructorBio}</p> : null}
            </div>
          </div>
        </section>
      ) : null}

      {course ? (
        <section id="fee" aria-labelledby="fee-title" className="bg-paper px-page py-24 text-slate-950 tb:py-28">
          <Head index={next()} title={t("class.home.feeHead")} tone="light" />
          <div className="mt-12 grid gap-10 dt:grid-cols-[5fr_7fr] dt:gap-16">
            <div className="flex flex-col gap-6 self-start bg-brand-600 p-7 text-white tb:p-9">
              <h2 id="fee-title" className="text-[22px] font-medium leading-snug">{t("class.home.feeTitle")}</h2>
              <p className="jost text-[64px] leading-none! tb:text-[84px]">{fee}</p>
              {course.priceBdt > 0 ? <p className="text-[18px] leading-relaxed text-white/90">{t("class.fee.once")}</p> : null}
              <Link href="/admission" className="flex min-h-[56px] items-center justify-between gap-4 bg-white px-5 text-[18px] font-medium text-brand-600 transition-colors hover:bg-slate-50">
                {t("class.cta.admit")}
                <Icon name="arrowRight" className="h-5 w-5" />
              </Link>
            </div>
            <div>
              <h3 className="jost text-[32px] leading-[1.3]! tb:text-[44px]">{t("class.home.stepsTitle")}</h3>
              <ol className="mt-7 border-b border-slate-950/16">
                {(course.priceBdt > 0 ? (["1", "2", "3", "4"] as const) : (["1", "4"] as const)).map((k, i) => (
                  <li key={k} className="flex gap-5 border-t border-slate-950/16 py-5">
                    <span aria-hidden="true" className="jost w-8 shrink-0 text-[28px] leading-[1.2]! text-brand-600">{n(i + 1)}</span>
                    <p className="text-[18px] leading-[1.6]">{t(`class.home.step${k}`)}</p>
                  </li>
                ))}
              </ol>
              {course.priceBdt > 0 ? <Link href="/refund" className="mt-4 inline-flex min-h-11 items-center text-[17px] font-medium text-brand-700 underline underline-offset-4">{t("nav.refund")}</Link> : null}
            </div>
          </div>
        </section>
      ) : null}

      <section id="faq" aria-labelledby="faq-title" className="scroll-mt-10 bg-paper px-page pb-28 pt-4 text-slate-950">
        <Head index={next()} title={t("home.sec.faq")} tone="light" />
        <div className="mt-12 flex flex-col gap-12 dt:flex-row dt:gap-5">
          <h2 id="faq-title" className="jost t-faq dt:flex-[5]">{t("home.faq.title")}</h2>
          <div className="dt:flex-[7]"><Faq t={t} area="class" limit={7} /></div>
        </div>
      </section>

      <section aria-labelledby="apply-title" className="bg-brand-600 px-page py-24 tb:py-28">
        <div className="flex flex-col gap-10 dt:flex-row dt:items-end dt:justify-between">
          <h2 id="apply-title" className="jost t-faq max-w-4xl">{t(anySeat ? "class.home.last" : "class.home.lastNoSeat")}</h2>
          <Link href="/admission" className="flex h-[60px] w-full items-center justify-between gap-6 bg-white px-6 text-lg font-medium text-brand-600 transition-colors hover:bg-slate-50 dt:w-[420px]">
            {t("class.cta.admit")}
            <Icon name="arrowRight" className="h-5 w-5" />
          </Link>
        </div>
      </section>
    </main>
  );
}
