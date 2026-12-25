import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { HeroMotion } from "@/components/art/HeroMotion";
import { ContactLines } from "@/components/ContactLines";
import { priceLabel } from "@/components/CourseCardView";
import { EnrollButton } from "@/components/EnrollButton";
import { Faq } from "@/components/Faq";
import { BuyBar } from "@/components/home/BuyBar";
import { Curriculum, outlineSize, previewHref } from "@/components/home/Curriculum";
import { getIntro, IntroVideo } from "@/components/home/IntroVideo";
import { Head } from "@/components/home/Section";
import { isSignature, titleSize } from "@/components/home/story";
import { Teacher } from "@/components/home/Teacher";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon } from "@/components/ui/Icon";
import { categoryIcon } from "@/components/ui/category";
import { formatBdt, formatNumber, formatTotalDuration } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { jsonLd, pageMeta } from "@/lib/page-meta";
import { showPendingNotice } from "@/lib/pending-notice";
import { safeDecodeSlug } from "@/lib/slug";
import { env } from "@/lib/env";
import { getCurrentUser } from "@/server/auth/guards";
import { getPublishedCourseBySlug } from "@/server/courses/catalog";
import { enrollAction } from "@/server/enrollment/actions";
import { enrollErrors } from "@/server/enrollment/form-messages";
import { isEnrolled } from "@/server/enrollment/service";
import { getFeaturedSlug } from "@/server/home/featured";
import { getCourseOutline } from "@/server/home/outline";
import { getPendingOrder } from "@/server/payments/orders";
import { getContact, type Contact } from "@/server/settings/contact";

type Props = { params: Promise<{ slug: string }> };

async function findCourse({ params }: Props) {
  const slug = safeDecodeSlug((await params).slug);
  return slug === null ? null : getPublishedCourseBySlug(slug);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const course = await findCourse(props);
  if (!course) return {};
  const meta = pageMeta({ title: course.title, description: course.summary, path: `/courses/${encodeURIComponent(course.slug)}`, lang: await getLang(), image: course.thumbnailUrl });
  // Demo courses show what the site can do; nobody should land on one from a search.
  return course.isDemo ? { ...meta, robots: { index: false } } : meta;
}

export default async function CoursePage(props: Props) {
  const course = await findCourse(props);
  if (!course) notFound();

  const lang = await getLang();
  const t = getT(lang);
  const tk = (key: string) => t(key as MessageKey);
  const n = (v: number) => formatNumber(v, lang);
  const [user, outline, featured, nonce] = await Promise.all([getCurrentUser(), getCourseOutline(course.id), getFeaturedSlug(), headers().then((h) => h.get("x-nonce") ?? undefined)]);
  const intro = featured === course.slug ? await getIntro() : null;

  const path = `/courses/${encodeURIComponent(course.slug)}`;
  const classroom = outline.lessonCount > 0 ? `/learn/${encodeURIComponent(course.slug)}` : "/dashboard";
  const freeHref = outline.free[0] ? previewHref(course.slug, outline.free[0].id) : null;
  const paid = course.priceBdt > 0;
  const price = priceLabel(course.priceBdt, lang, t);
  const time = formatTotalDuration(course.totalDurationSec, lang);

  // What the visitor can do here: one main button, and it is the same one everywhere on the page.
  const owned = user !== null && (user.role === "ADMIN" || (await isEnrolled(user.id, course.id)));
  const order = user !== null && !owned ? await getPendingOrder(user.id, course.id) : null;
  const waiting = showPendingNotice(order !== null, course.priceBdt);
  const main = owned
    ? { href: classroom, label: t("public.course.continue") }
    : waiting
      ? { href: "/dashboard", label: t("public.course.toDashboard") }
      : { href: user ? "#enroll" : `/register?next=${encodeURIComponent(path)}`, label: t("enroll.button") };

  const signature = isSignature(course.slug);
  const change = signature ? [1, 2, 3, 4].map((i) => [tk(`public.sense.${i}.before`), tk(`public.sense.${i}.after`)] as const) : [];
  const gets = [
    ...(outline.lessonCount > 0 ? [outlineSize(outline, lang, t)] : []),
    ...(time ? [t("public.course.getTime").replace("{time}", time)] : []),
    ...(outline.practiceCount > 0 ? [t("public.plan.practice").replace("{n}", n(outline.practiceCount))] : []),
    ...(course.quizCount > 0 ? [t("public.plan.quizzes").replace("{n}", n(course.quizCount))] : []),
    t("public.course.getCert"),
    t("public.course.getDevices"),
  ];
  const buy = owned
    ? { title: t("public.course.buyOwned"), body: t("public.course.buyOwnedBody") }
    : waiting
      ? { title: t("public.course.buyPending"), body: t("enroll.pendingBody") }
      : freeHref
        ? { title: t("public.course.buyFree"), body: outline.free.length === 1 ? t("public.course.buyFreeBodyOne") : t("public.course.buyFreeBody").replace("{n}", n(outline.free.length)) }
        : { title: t("public.course.buyPlain"), body: t(paid ? "public.course.buyPaidBody" : "public.course.buyPlainBody") };

  let chapter = 0;
  const next = () => String(++chapter).padStart(2, "0");

  return (
    <main className="bg-ink text-white">
      {course.isDemo ? null : (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: jsonLd({
              "@type": "Course",
              name: course.title,
              description: course.summary,
              url: new URL(path, env.APP_URL).href,
              provider: { "@type": "Organization", name: t("brand.name"), url: env.APP_URL },
              offers: { "@type": "Offer", category: paid ? "Paid" : "Free", price: course.priceBdt, priceCurrency: "BDT" },
            }),
          }}
        />
      )}

      <section aria-labelledby="course-title" className="relative overflow-hidden px-page pb-20 pt-8">
        <div aria-hidden="true" className="absolute inset-0 opacity-70 [mask-image:linear-gradient(#000_40%,transparent)]">
          <HeroMotion />
        </div>
        <div className="relative">
          <Head
            index={
              <Link href="/courses" className="-my-3 inline-block py-3 underline-offset-4 hover:underline">
                {t("public.course.crumb")}
              </Link>
            }
            title={t(`level.${course.level}`)}
            note={outline.lessonCount > 0 ? outlineSize(outline, lang, t) : undefined}
          />
          <div className="mt-10 grid items-end gap-10 dt:grid-cols-2 dt:gap-14">
            <div className="min-w-0">
              {course.isDemo ? (
                <p className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px] text-white/80">
                  <span className="bg-white px-2.5 py-1 font-medium text-brand-600">{t("course.demo")}</span>
                  {t("course.demoNotice")}
                </p>
              ) : null}
              <h1 id="course-title" className={`jost break-words font-medium! leading-[1.14]! ${titleSize(course.title)}`}>
                {course.title}
              </h1>
              <p className="mt-6 max-w-xl text-[19px] leading-[1.6] text-white/85">{course.summary}</p>
              <div id="enroll" className="mt-9 flex scroll-mt-28 flex-wrap items-start gap-x-6 gap-y-5 border-t border-white/20 pt-6">
                {owned ? null : (
                  <p className="shrink-0">
                    {/* With an order open, the price that counts is the order's: a coupon or a later price change makes it differ. */}
                    <span className="label block text-white/70">{t(waiting ? "public.contact.amount" : paid ? "public.course.once" : "public.course.price")}</span>
                    <span className="jost mt-1 block text-[44px] leading-none!">{waiting && order ? formatBdt(order.amountBdt, lang) : price}</span>
                  </p>
                )}
                <div className="min-w-[17rem] flex-1">
                  <div className={`flex flex-col gap-3 ${waiting ? "" : "min-[430px]:flex-row min-[430px]:items-start"}`}>
                    <div className="flex-1">
                      {waiting ? (
                        <Waiting title={t("enroll.pendingTitle")} body={t("enroll.pendingBody")} steps={t("public.course.seeSteps")} pay={<HowToPay contact={await getContact()} t={t} />} />
                      ) : user && !owned ? (
                        <EnrollButton
                          action={enrollAction.bind(null, course.id)}
                          label={t("enroll.button")}
                          pendingLabel={t("enroll.working")}
                          enrolledMessage={t("enroll.success.enrolled")}
                          pendingPaymentMessage={t("enroll.success.pending")}
                          errors={enrollErrors(t)}
                          coupon={paid ? { ask: t("public.course.haveCoupon"), label: t("enroll.coupon") } : undefined}
                          classroomHref={classroom}
                        />
                      ) : (
                        <Link href={main.href} className="btn-light h-[54px] w-full whitespace-nowrap">
                          {main.label}
                          <Icon name="arrowRight" className="h-4 w-4" />
                        </Link>
                      )}
                    </div>
                    {freeHref && !owned ? (
                      <Link href={freeHref} className={`btn-ghost h-[54px] gap-2! whitespace-nowrap ${waiting ? "" : "min-[430px]:flex-1"}`}>
                        <Icon name="play" className="h-4 w-4" />
                        {t("public.course.freeLesson")}
                      </Link>
                    ) : null}
                  </div>
                </div>
                {user === null ? <p className="w-full max-w-xl text-[15px] leading-[1.6] text-white/75">{t("public.course.accountFirst")}</p> : null}
                {user && !owned && !waiting && paid ? <p className="w-full max-w-xl text-[15px] leading-[1.6] text-white/75">{t("public.course.noCharge")}</p> : null}
              </div>
            </div>
            {intro?.video ? (
              <IntroVideo intro={intro} fallbackHref={freeHref ?? "#curriculum"} t={t} className="video-glow w-full [&:fullscreen]:aspect-auto [&:fullscreen]:rounded-none" />
            ) : (
              <div className="overflow-hidden rounded-[14px]">
                <CourseCover eager theme={course.coverTheme} icon={categoryIcon(course.category)} image={course.thumbnailUrl} />
              </div>
            )}
          </div>
        </div>
      </section>

      {change.length > 0 ? (
        <Paper id="change-title" index={next()} label={t("public.course.change")} title={t("public.course.changeTitle")}>
          <ul className="mt-12 border-b border-slate-950/16">
            {change.map(([before, after]) => (
              <li key={before} className="grid items-stretch gap-3 border-t border-slate-950/16 py-4 tb:grid-cols-2 tb:gap-5">
                <p className="flex items-center gap-4 py-1 text-[17px] leading-snug text-[#3f4654] tb:text-[19px]">
                  <Icon name="close" className="h-5 w-5 text-slate-500" label={t("public.course.before")} />
                  {before}
                </p>
                <p className="flex items-center gap-4 bg-white px-5 py-4 text-[17px] font-medium leading-snug tb:text-[19px]">
                  <Icon name="check" className="h-5 w-5 text-brand-600" label={t("public.course.after")} />
                  {after}
                </p>
              </li>
            ))}
          </ul>
        </Paper>
      ) : course.outcomes.length > 0 ? (
        <Paper id="change-title" index={next()} label={t("public.course.change")} title={t("public.course.outcomesTitle")}>
          <ul className="mt-12 grid gap-3 tb:grid-cols-2 tb:gap-5">
            {course.outcomes.map((o) => (
              <li key={o} className="flex items-center gap-4 bg-white px-5 py-4 text-[17px] font-medium leading-snug tb:text-[19px]">
                <Icon name="check" className="h-5 w-5 text-brand-600" />
                <span className="min-w-0 break-words">{o}</span>
              </li>
            ))}
          </ul>
        </Paper>
      ) : null}

      {outline.modules.length > 0 ? (
        <div id="curriculum" className="pt-24">
          <Curriculum index={next()} outline={outline} slug={course.slug} lead={t(signature ? "public.sense.lead" : "public.outline.lead")} owned={owned} lang={lang} t={t} />
        </div>
      ) : null}

      {course.instructorName ? (
        <div className={outline.modules.length > 0 ? "" : "pt-24"}>
          <Teacher index={next()} course={course} t={t} />
        </div>
      ) : null}

      <Paper id="details-title" index={next()} label={t("public.course.details")} title={t("public.course.detailsTitle")}>
        <div className="mt-12 grid gap-12 dt:grid-cols-[5fr_7fr] dt:gap-14">
          {/* Plain text only (React escapes it); line breaks are kept by whitespace-pre-line. */}
          {course.description ? <p className="whitespace-pre-line break-words text-[18px] leading-[1.7] text-[#303a49]">{course.description}</p> : null}
          <div className={`grid content-start gap-5 ${course.requirements.length > 0 ? "tb:grid-cols-2" : ""} ${course.description ? "" : "dt:col-span-2"}`}>
            {course.requirements.length > 0 ? <Facts title={t("public.course.needs")} items={course.requirements} /> : null}
            <Facts title={t("public.course.gets")} items={gets} />
            {signature && course.outcomes.length > 0 ? <Facts wide title={t("public.course.outcomesTitle")} items={course.outcomes} /> : null}
          </div>
        </div>
      </Paper>

      <section aria-labelledby="faq-title" className="bg-paper px-page pb-24 text-slate-950">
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

      <section id="buy" aria-labelledby="buy-title" className="bg-brand-600 px-page py-24">
        <Head index={next()} title={t("home.sec.tuition")} tone="blue" />
        <div className="mt-12 flex flex-col gap-10 dt:flex-row dt:items-end dt:justify-between">
          <div className="max-w-3xl">
            <h2 id="buy-title" className="jost t-faq">
              {buy.title}
            </h2>
            <p className="mt-5 max-w-xl text-[17px] leading-[1.6] text-white/85">{buy.body}</p>
          </div>
          <div className="flex w-full flex-col gap-3 dt:w-[400px]">
            <Link href={main.href} className="flex min-h-[60px] items-center justify-between gap-4 bg-white px-6 text-lg font-medium text-brand-600 transition-colors hover:bg-slate-50">
              {paid && !owned && !waiting ? t("public.course.enrolFor").replace("{price}", formatBdt(course.priceBdt, lang)) : main.label}
              <Icon name="arrowRight" className="h-5 w-5" />
            </Link>
            {freeHref && !owned ? (
              <Link href={freeHref} className="btn-glass h-[56px]">
                {t(waiting ? "public.course.freeLesson" : "public.course.freeFirst")}
              </Link>
            ) : null}
          </div>
        </div>
        {paid && !owned ? (
          <div id="steps" className="mt-16 scroll-mt-28">
            <h3 className="text-[20px] font-medium">{t("public.course.howTitle")}</h3>
            <ol className="mt-5 grid gap-px bg-white/30 tb:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <li key={i} className="bg-brand-600 py-5 tb:pr-6 tb:[&:not(:first-child)]:pl-6">
                  <span className="label text-white/80">{n(i)}</span>
                  <p className="mt-2 text-[19px] font-medium leading-snug">{tk(`public.course.how${i}`)}</p>
                  <p className="mt-2 text-[16px] leading-[1.6] text-white/85">{tk(`public.course.how${i}Body`)}</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </section>

      {waiting ? null : <BuyBar price={price} label={main.label} href={main.href} hideNear={["#enroll", "#buy", "footer"]} />}
    </main>
  );
}

function Paper({ id, index, label, title, children }: { id: string; index: string; label: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="bg-paper px-page py-24 text-slate-950">
      <Head index={index} title={label} tone="light" />
      <h2 id={id} className="jost mt-12 max-w-4xl text-[40px] tb:text-[60px] dt:text-[72px]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Facts({ title, items, wide = false }: { title: string; items: string[]; wide?: boolean }) {
  return (
    <div className={`bg-white p-6 tb:p-7 ${wide ? "tb:col-span-full" : ""}`}>
      <h3 className="text-[20px] font-medium">{title}</h3>
      <ul className={`mt-4 border-b border-slate-950/14 ${wide ? "tb:grid tb:grid-cols-2 tb:gap-x-8" : ""}`}>
        {items.map((it) => (
          <li key={it} className="flex gap-3 border-t border-slate-950/14 py-3 text-[16px] leading-snug text-[#303a49]">
            <Icon name="check" className="mt-0.5 h-4 w-4 text-brand-600" />
            <span className="min-w-0 break-words">{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the owner wrote about sending the money, and where to ask. */
function HowToPay({ contact, t }: { contact: Contact; t: (key: MessageKey) => string }) {
  if (!contact.payment && !contact.phone && !contact.email) return null;
  return (
    <div className="mt-4 border-t border-slate-950/16 pt-4 text-[16px]">
      {contact.payment ? (
        <>
          <p className="font-medium">{t("public.contact.pay")}</p>
          <p className="mt-1 whitespace-pre-line break-words leading-[1.6] text-[#303a49]">{contact.payment}</p>
        </>
      ) : null}
      <ContactLines contact={contact} t={t} className={contact.payment ? "mt-2" : ""} />
    </div>
  );
}

/** The order is with the trainer: said calmly, where the button was. */
function Waiting({ title, body, steps, pay }: { title: string; body: string; steps: string; pay: ReactNode }) {
  return (
    <div role="status" className="bg-white p-5 text-slate-950">
      <p className="flex items-center gap-3 text-[18px] font-medium">
        <Icon name="clock" className="h-5 w-5 text-brand-600" />
        {title}
      </p>
      <p className="mt-2 text-[16px] leading-[1.6] text-[#3f4654]">{body}</p>
      {pay}
      <a href="#steps" className="mt-2 inline-flex min-h-11 items-center text-[16px] font-medium text-brand-600 underline underline-offset-4 hover:text-brand-700">
        {steps}
      </a>
    </div>
  );
}
