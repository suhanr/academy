import Link from "next/link";
import { formatBdt, formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listPendingOrders } from "@/server/enrollment/queries";
import { listEnrollments } from "@/server/enrollment/service";
import { progressByCourse } from "@/server/learning/progress";

// Per-user page: never cached or indexed.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function DashboardPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [enrollments, pending] = await Promise.all([listEnrollments(user.id), listPendingOrders(user.id)]);
  const progress = await progressByCourse(user.id, enrollments.map((e) => e.course.id));

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-4 py-8">
      <h1 className="text-3xl font-bold">{t("dashboard.title")}</h1>

      <section aria-labelledby="my-courses-title">
        <h2 id="my-courses-title" className="text-xl font-semibold">
          {t("dashboard.myCourses")}
        </h2>
        {enrollments.length === 0 ? (
          <div className="mt-4 space-y-3">
            <p className="text-slate-700">{t("dashboard.empty")}</p>
            <Link href="/courses" className="inline-block font-medium underline">
              {t("dashboard.browse")}
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {enrollments.map(({ course, enrolledAt }) => {
              const p = progress.get(course.id) ?? { total: 0, completed: 0, percent: 0 };
              return (
              <li key={course.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="text-lg font-semibold">
                  <Link href={`/courses/${encodeURIComponent(course.slug)}`} className="hover:underline">
                    {course.title}
                  </Link>
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  {t("course.lessons")}: {formatNumber(course.lessonCount, lang)}
                </p>
                <p className="text-sm text-slate-600">
                  {t("dashboard.enrolledOn")}: {formatDate(enrolledAt, lang)}
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-emerald-500" style={{ width: `${p.percent}%` }} />
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {formatNumber(p.completed, lang)} / {formatNumber(p.total, lang)} {t("learn.lessonsDone")} ({formatNumber(p.percent, lang)}%)
                </p>
                <Link
                  href={`/learn/${encodeURIComponent(course.slug)}`}
                  className="mt-3 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  {p.completed > 0 ? t("dashboard.continue") : t("course.startLearning")}
                </Link>
              </li>
              );
            })}
          </ul>
        )}
      </section>

      {pending.length > 0 ? (
        <section aria-labelledby="pending-title">
          <h2 id="pending-title" className="text-xl font-semibold">
            {t("dashboard.pendingTitle")}
          </h2>
          <p className="mt-2 text-sm text-slate-700">{t("dashboard.pendingIntro")}</p>
          <ul className="mt-4 space-y-3">
            {pending.map((o) => (
              <li key={o.orderId} className="rounded-lg border border-amber-300 bg-amber-50 p-4">
                <h3 className="font-semibold">
                  <Link href={`/courses/${encodeURIComponent(o.courseSlug)}`} className="hover:underline">
                    {o.courseTitle}
                  </Link>
                </h3>
                <p className="mt-1 text-sm">
                  {t("course.price")}: {formatBdt(o.amountBdt, lang)}
                </p>
                <p className="text-sm">
                  {t("dashboard.requestedOn")}: {formatDate(o.createdAt, lang)}
                </p>
                <p className="mt-2 text-sm font-medium text-amber-900">{t("order.awaitingConfirmation")}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
