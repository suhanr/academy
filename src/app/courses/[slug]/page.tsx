import Link from "next/link";
import { notFound } from "next/navigation";
import { priceLabel } from "@/components/CourseCardView";
import { EnrollButton } from "@/components/EnrollButton";
import { formatDuration, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { showPendingNotice } from "@/lib/pending-notice";
import { safeDecodeSlug } from "@/lib/slug";
import { getCurrentUser } from "@/server/auth/guards";
import { getPublishedCourseBySlug } from "@/server/courses/catalog";
import { enrollAction } from "@/server/enrollment/actions";
import { enrollErrors } from "@/server/enrollment/form-messages";
import { isEnrolled } from "@/server/enrollment/service";
import { getPendingOrder } from "@/server/payments/orders";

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
  const coursePath = `/courses/${encodeURIComponent(course.slug)}`;
  const buttonClass =
    "inline-block rounded-lg bg-indigo-600 px-5 py-2.5 font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <header>
            <h1 className="text-3xl font-bold">{course.title}</h1>
            <p className="mt-3 text-lg text-slate-700">{course.summary}</p>
          </header>

          <section aria-labelledby="about-title">
            <h2 id="about-title" className="text-xl font-semibold">
              {t("course.about")}
            </h2>
            {/* Plain text only (React escapes it); line breaks are kept by whitespace-pre-wrap. */}
            <p className="mt-3 whitespace-pre-wrap break-words text-slate-800">{course.description}</p>
          </section>

          <section aria-labelledby="outline-title">
            <h2 id="outline-title" className="text-xl font-semibold">
              {t("course.outline")}
            </h2>
            <ol className="mt-4 space-y-4">
              {course.modules.map((m) => (
                <li key={m.id} className="rounded-xl border border-slate-200 bg-white">
                  <h3 className="border-b border-slate-200 bg-slate-50 px-4 py-2 font-semibold">{m.title}</h3>
                  <ul className="divide-y divide-slate-100">
                    {m.lessons.map((l) => (
                      <li key={l.id} className="flex items-baseline justify-between gap-4 px-4 py-2 text-sm">
                        <span>{l.title}</span>
                        {l.durationSec !== null ? (
                          <span className="shrink-0 text-slate-600">{formatDuration(l.durationSec, lang)}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="lg:col-span-1">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-6">
            <p className="text-3xl font-bold">{priceLabel(course.priceBdt, lang, t)}</p>
            <p className="text-sm text-slate-600">
              {t("course.lessons")}: {formatNumber(course.lessonCount, lang)}
            </p>

            {!user ? (
              <Link href={`/login?next=${encodeURIComponent(coursePath)}`} className={buttonClass}>
                {t("course.loginToEnroll")}
              </Link>
            ) : enrolled ? (
              <div className="space-y-3">
                <p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800">
                  {t("enroll.alreadyEnrolled")}
                </p>
                <Link href={`/learn/${encodeURIComponent(course.slug)}`} className={buttonClass}>
                  {t("course.startLearning")}
                </Link>
              </div>
            ) : showPendingNotice(pendingOrder !== null, course.priceBdt) ? (
              <div role="status" className="space-y-1 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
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
                />
                {course.priceBdt > 0 ? <p className="text-xs text-slate-600">{t("enroll.paidNote")}</p> : null}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
