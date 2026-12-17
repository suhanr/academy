import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CourseCardView, priceLabel } from "@/components/CourseCardView";
import { EnrollButton } from "@/components/EnrollButton";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon } from "@/components/ui/Icon";
import { categoryIcon } from "@/components/ui/category";
import { isCategory } from "@/lib/catalog-meta";
import { formatDuration, formatNumber, formatTotalDuration } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { showPendingNotice } from "@/lib/pending-notice";
import { safeDecodeSlug } from "@/lib/slug";
import { getCurrentUser } from "@/server/auth/guards";
import { getPublishedCourseBySlug, listRelatedCourses } from "@/server/courses/catalog";
import { enrollAction } from "@/server/enrollment/actions";
import { enrollErrors } from "@/server/enrollment/form-messages";
import { isEnrolled } from "@/server/enrollment/service";
import { getPendingOrder } from "@/server/payments/orders";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = safeDecodeSlug((await params).slug);
  const course = slug === null ? null : await getPublishedCourseBySlug(slug);
  return course ? { title: course.title, description: course.summary } : {};
}

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = safeDecodeSlug((await params).slug);
  if (slug === null) notFound();
  const course = await getPublishedCourseBySlug(slug);
  if (course === null) notFound();

  const lang = await getLang();
  const t = getT(lang);
  const user = await getCurrentUser();
  const enrolled = user ? await isEnrolled(user.id, course.id) : false;
  const pendingOrder = user && !enrolled ? await getPendingOrder(user.id, course.id) : null;
  const related = await listRelatedCourses(course);
  const coursePath = `/courses/${encodeURIComponent(course.slug)}`;
  const total = formatTotalDuration(course.totalDurationSec, lang);
  const buttonClass =
    "inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-5 font-semibold text-white shadow-md shadow-brand-600/25 transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2";
  const facts: Array<{ icon: "target" | "layers" | "clock" | "quiz"; text: string }> = [
    { icon: "target", text: t(`level.${course.level}`) },
    { icon: "layers", text: `${formatNumber(course.lessonCount, lang)} ${t("course.lessonsCount")}` },
    ...(total ? [{ icon: "clock" as const, text: total }] : []),
    ...(course.quizCount > 0 ? [{ icon: "quiz" as const, text: `${formatNumber(course.quizCount, lang)} ${t("course.quizzesCount")}` }] : []),
  ];
  const includes = [
    { icon: "video" as const, text: t("course.inc.video") },
    { icon: "quiz" as const, text: t("course.inc.quiz") },
    { icon: "calendar" as const, text: t("course.inc.live") },
    { icon: "award" as const, text: t("course.inc.cert") },
    { icon: "globe" as const, text: t("course.inc.devices") },
  ];

  return (
    <main>
      <section className="bg-slate-950 text-white">
        <div className="mx-auto max-w-[76rem] px-3.5 pb-12 pt-8 sm:px-8 lg:pb-24">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-slate-300">
            <Link href="/courses" className="hover:text-white hover:underline">
              {t("nav.courses")}
            </Link>
            {isCategory(course.category) ? (
              <>
                <Icon name="chevronRight" className="h-3.5 w-3.5" />
                <Link href={`/courses?category=${course.category}`} className="hover:text-white hover:underline">
                  {t(`category.${course.category}`)}
                </Link>
              </>
            ) : null}
          </nav>
          <div className="mt-6 max-w-3xl lg:pr-[360px]">
            {course.isDemo ? (
              <p className="mb-3 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-brand-100">{t("course.demo")}</p>
            ) : null}
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{course.title}</h1>
            <p className="mt-4 text-lg text-slate-300">{course.summary}</p>
            {course.instructorName ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-slate-200">
                <Icon name="user" className="h-4 w-4" />
                <span>
                  <strong className="font-semibold text-white">{course.instructorName}</strong>
                  {course.instructorTitle ? ` · ${course.instructorTitle}` : ""}
                </span>
              </p>
            ) : null}
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-200">
              {facts.map((f) => (
                <li key={f.text} className="inline-flex items-center gap-1.5">
                  <Icon name={f.icon} className="h-4 w-4 text-brand-300" />
                  {f.text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-[76rem] gap-8 px-3.5 py-8 sm:px-8 lg:grid-cols-[1fr_340px]">
        <aside className="lg:order-2 lg:-mt-52">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift lg:sticky lg:top-24">
            <CourseCover theme={course.coverTheme} icon={categoryIcon(course.category)} image={course.thumbnailUrl} />
            <div className="space-y-4 p-5">
              <p className={`text-3xl font-extrabold ${course.priceBdt === 0 ? "text-emerald-700" : ""}`}>{priceLabel(course.priceBdt, lang, t)}</p>

              {!user ? (
                <Link href={`/login?next=${encodeURIComponent(coursePath)}`} className={buttonClass}>
                  {t("course.loginToEnroll")}
                </Link>
              ) : enrolled ? (
                <div className="space-y-3">
                  <p role="status" className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800">
                    <Icon name="check" className="h-4 w-4" />
                    {t("enroll.alreadyEnrolled")}
                  </p>
                  <Link href={`/learn/${encodeURIComponent(course.slug)}`} className={buttonClass}>
                    {t("course.startLearning")}
                  </Link>
                </div>
              ) : showPendingNotice(pendingOrder !== null, course.priceBdt) ? (
                <div role="status" className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-semibold">{t("enroll.pendingTitle")}</p>
                  <p>{t("enroll.pendingBody")}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <EnrollButton
                    action={enrollAction.bind(null, course.id)}
                    label={t("enroll.button")}
                    pendingLabel={t("enroll.working")}
                    enrolledMessage={t("enroll.success.enrolled")}
                    pendingPaymentMessage={t("enroll.success.pending")}
                    errors={enrollErrors(t)}
                    couponLabel={course.priceBdt > 0 ? t("enroll.coupon") : undefined}
                  />
                  {course.priceBdt > 0 ? <p className="text-xs text-slate-600">{t("enroll.paidNote")}</p> : null}
                </div>
              )}

              <div className="border-t border-slate-100 pt-4">
                <h2 className="text-sm font-semibold">{t("course.includesTitle")}</h2>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
                  {includes.map((i) => (
                    <li key={i.text} className="flex items-center gap-2.5">
                      <Icon name={i.icon} className="h-4 w-4 text-brand-600" />
                      {i.text}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-10 lg:order-1">
          {course.isDemo ? (
            <p className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">{t("course.demoNotice")}</p>
          ) : null}

          {course.outcomes.length > 0 ? (
            <section aria-labelledby="learn-title" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <h2 id="learn-title" className="text-xl font-bold">
                {t("course.learnTitle")}
              </h2>
              <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {course.outcomes.map((o) => (
                  <li key={o} className="flex items-start gap-2.5 text-sm text-slate-800">
                    <Icon name="check" className="mt-0.5 h-4 w-4 text-emerald-600" />
                    <span>{o}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="outline-title">
            <h2 id="outline-title" className="text-xl font-bold">
              {t("course.outline")}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {formatNumber(course.modules.length, lang)} {t("course.modulesCount")} · {formatNumber(course.lessonCount, lang)} {t("course.lessonsCount")}
              {total ? ` · ${total}` : ""}
            </p>
            <ol className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
              {course.modules.map((m, i) => (
                <li key={m.id}>
                  <details open={i === 0} className="group">
                    <summary className="flex min-h-14 items-center justify-between gap-4 bg-slate-50 px-5 py-3 hover:bg-slate-100">
                      <h3 className="font-semibold">{m.title}</h3>
                      <span className="flex shrink-0 items-center gap-3 text-xs text-slate-600">
                        {formatNumber(m.lessons.length, lang)} {t("course.lessonsCount")}
                        <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
                      </span>
                    </summary>
                    <ul className="divide-y divide-slate-100">
                      {m.lessons.map((l) => (
                        <li key={l.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                          <span className="flex min-w-0 items-center gap-3">
                            <Icon name="play" className={`h-3.5 w-3.5 ${l.isFreePreview ? "text-brand-600" : "text-slate-400"}`} />
                            {l.isFreePreview ? (
                              <Link href={`/preview/${encodeURIComponent(course.slug)}/${encodeURIComponent(l.id)}`} className="truncate font-medium text-brand-700 hover:underline">
                                {l.title}
                              </Link>
                            ) : (
                              <span className="truncate">{l.title}</span>
                            )}
                            {l.isFreePreview ? (
                              <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">{t("preview.badge")}</span>
                            ) : null}
                            {l.hasQuiz ? (
                              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{t("learn.hasQuiz")}</span>
                            ) : null}
                          </span>
                          {l.durationSec !== null ? <span className="shrink-0 text-slate-600">{formatDuration(l.durationSec, lang)}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ol>
          </section>

          {course.requirements.length > 0 ? (
            <section aria-labelledby="req-title">
              <h2 id="req-title" className="text-xl font-bold">
                {t("course.requirementsTitle")}
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-slate-800 marker:text-brand-500">
                {course.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="about-title">
            <h2 id="about-title" className="text-xl font-bold">
              {t("course.about")}
            </h2>
            {/* Plain text only (React escapes it); line breaks are kept by whitespace-pre-wrap. */}
            <p className="mt-3 whitespace-pre-wrap break-words text-slate-800">{course.description}</p>
          </section>

          {course.instructorName ? (
            <section aria-labelledby="inst-title" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <h2 id="inst-title" className="text-xl font-bold">
                {t("course.instructorTitle")}
              </h2>
              <div className="mt-4 flex items-start gap-4">
                {course.instructorImage.startsWith("/media/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={course.instructorImage} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white shadow-card" />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-brand-800 text-xl text-white">
                    {course.instructorName.trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <div>
                  <p className="font-semibold">{course.instructorName}</p>
                  {course.instructorTitle ? <p className="text-sm text-slate-600">{course.instructorTitle}</p> : null}
                  {course.instructorBio ? <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{course.instructorBio}</p> : null}
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {related.length > 0 ? (
        <section aria-labelledby="related-title" className="mx-auto max-w-[76rem] px-3.5 pb-4 sm:px-8">
          <h2 id="related-title" className="text-xl font-bold">
            {t("course.related")}
          </h2>
          <ul className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((c) => (
              <CourseCardView key={c.id} course={c} lang={lang} t={t} />
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
