import Link from "next/link";
import { CourseCardView } from "@/components/CourseCardView";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { categoryIcon } from "@/components/ui/category";
import { db } from "@/lib/db";
import { formatBdt, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listPublishedCourses } from "@/server/courses/catalog";
import { listPendingOrders } from "@/server/enrollment/queries";
import { listEnrollments } from "@/server/enrollment/service";
import { listLiveSessionsForStudent } from "@/server/learning/live";
import { lastActiveCourseId, progressByCourse } from "@/server/learning/progress";

// Per-user page: never cached or indexed.
export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard", robots: { index: false, follow: false } };

export default async function DashboardPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [enrollments, pending, sessions, certCount, lastId, catalog] = await Promise.all([
    listEnrollments(user.id),
    listPendingOrders(user.id),
    listLiveSessionsForStudent(user.id),
    db.certificate.count({ where: { userId: user.id } }),
    lastActiveCourseId(user.id),
    listPublishedCourses(),
  ]);
  const progress = await progressByCourse(user.id, enrollments.map((e) => e.course.id));
  const empty = { total: 0, completed: 0, percent: 0 };
  const lessonsDone = [...progress.values()].reduce((sum, p) => sum + p.completed, 0);
  const upcoming = sessions.filter((s) => s.booked && !s.cancelled).slice(0, 3);
  const enrolledIds = new Set(enrollments.map((e) => e.course.id));
  const pendingSlugs = new Set(pending.map((o) => o.courseSlug));
  const recommended = catalog.filter((c) => !enrolledIds.has(c.id) && !pendingSlugs.has(c.slug)).slice(0, 3);

  // "Continue learning": the course touched last, else the first unfinished one.
  const inProgress = enrollments.filter((e) => (progress.get(e.course.id) ?? empty).percent < 100);
  const featured = enrollments.find((e) => e.course.id === lastId && (progress.get(e.course.id) ?? empty).percent < 100) ?? inProgress[0];
  const fp = featured ? (progress.get(featured.course.id) ?? empty) : empty;

  const stats: Array<{ icon: IconName; label: string; value: number }> = [
    { icon: "book", label: t("dash.stat.courses"), value: enrollments.length },
    { icon: "check", label: t("dash.stat.lessons"), value: lessonsDone },
    { icon: "award", label: t("dash.stat.certs"), value: certCount },
    { icon: "calendar", label: t("dash.stat.sessions"), value: upcoming.length },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">
          <span className="sr-only">{t("dashboard.title")}: </span>
          {t("dash.welcome")} {user.name.split(" ")[0]}
        </h1>
        <p className="mt-1 text-slate-700">{t("dash.sub")}</p>
      </header>

      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon name={s.icon} className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-2xl font-bold leading-none">{formatNumber(s.value, lang)}</span>
              <span className="text-sm text-slate-600">{s.label}</span>
            </span>
          </li>
        ))}
      </ul>

      {featured ? (
        <section aria-labelledby="continue-title">
          <h2 id="continue-title" className="sr-only">
            {t("dash.continueTitle")}
          </h2>
          <div className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card md:grid-cols-[320px_1fr]">
            <CourseCover theme={featured.course.coverTheme} icon={categoryIcon(featured.course.category)} image={featured.course.thumbnailUrl} className="md:h-full md:!aspect-auto" />
            <div className="flex flex-col justify-center gap-3 p-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{t("dash.continueTitle")}</p>
              <p className="text-xl font-bold">{featured.course.title}</p>
              <ProgressBar percent={fp.percent} label={featured.course.title} />
              <p className="text-sm text-slate-600">
                {formatNumber(fp.completed, lang)} / {formatNumber(fp.total, lang)} {t("learn.lessonsDone")} ({formatNumber(fp.percent, lang)}%)
              </p>
              <div>
                <Link
                  href={`/learn/${encodeURIComponent(featured.course.slug)}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 font-semibold text-white shadow-md shadow-brand-600/25 transition-colors hover:bg-brand-700"
                >
                  <Icon name="play" className="h-4 w-4" />
                  {fp.completed > 0 ? t("dashboard.continue") : t("course.startLearning")}
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="my-courses-title">
        <h2 id="my-courses-title" className="text-2xl font-bold tracking-tight">
          {t("dashboard.myCourses")}
        </h2>
        {enrollments.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <Icon name="book" className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-slate-700">{t("dashboard.empty")}</p>
            <Link href="/courses" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700">
              {t("dashboard.browse")}
            </Link>
          </div>
        ) : (
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {enrollments.map(({ course, enrolledAt }) => {
              const p = progress.get(course.id) ?? empty;
              const done = p.total > 0 && p.percent === 100;
              return (
                <li key={course.id} className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-lift">
                  <CourseCover theme={course.coverTheme} icon={categoryIcon(course.category)} image={course.thumbnailUrl} />
                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <h3 className="text-lg font-semibold leading-snug">
                      <Link href={`/learn/${encodeURIComponent(course.slug)}`} className="after:absolute after:inset-0 hover:text-brand-700 focus:outline-none">
                        {course.title}
                      </Link>
                    </h3>
                    <div>
                      <ProgressBar percent={p.percent} label={course.title} />
                      <p className="mt-1.5 text-xs text-slate-600">
                        {formatNumber(p.completed, lang)} / {formatNumber(p.total, lang)} {t("learn.lessonsDone")} ({formatNumber(p.percent, lang)}%)
                      </p>
                    </div>
                    <p className="mt-auto text-xs text-slate-600">
                      {t("dashboard.enrolledOn")}: {formatDate(enrolledAt, lang)}
                    </p>
                    {done ? (
                      <Link
                        href={`/certificate/${encodeURIComponent(course.slug)}`}
                        className="relative z-10 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        <Icon name="award" className="h-4 w-4" />
                        {t("dash.certificate")}
                      </Link>
                    ) : (
                      <span className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand-50 px-4 text-sm font-semibold text-brand-700">
                        {p.completed > 0 ? t("dashboard.continue") : t("course.startLearning")}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="upcoming-title">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="upcoming-title" className="text-2xl font-bold tracking-tight">
            {t("dash.upcoming")}
          </h2>
          <Link href="/live" className="text-sm font-semibold text-brand-700 hover:underline">
            {t("dash.allSessions")}
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="mt-3 text-slate-700">{t("dash.noUpcoming")}</p>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {upcoming.map((s) => (
              <li key={s.id} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Icon name="calendar" className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{s.title}</p>
                  <p className="truncate text-xs text-slate-600">{s.courseTitle}</p>
                  <p className="mt-1 text-sm text-slate-800">{formatDateTime(s.startsAt, lang)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {pending.length > 0 ? (
        <section aria-labelledby="pending-title">
          <h2 id="pending-title" className="text-2xl font-bold tracking-tight">
            {t("dashboard.pendingTitle")}
          </h2>
          <p className="mt-2 text-sm text-slate-700">{t("dashboard.pendingIntro")}</p>
          <ul className="mt-4 space-y-3">
            {pending.map((o) => (
              <li key={o.orderId} className="rounded-xl border border-amber-300 bg-amber-50 p-4">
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

      {recommended.length > 0 ? (
        <section aria-labelledby="rec-title">
          <h2 id="rec-title" className="text-2xl font-bold tracking-tight">
            {t("dash.recommended")}
          </h2>
          <ul className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recommended.map((c) => (
              <CourseCardView key={c.id} course={c} lang={lang} t={t} />
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
