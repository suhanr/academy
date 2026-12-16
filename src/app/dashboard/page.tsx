import Link from "next/link";
import { BarChart } from "@/components/portal/Charts";
import { Panel, StatTile } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listEnrollments } from "@/server/enrollment/service";
import { getFeaturedSlug } from "@/server/home/featured";
import { listLiveSessionsForStudent } from "@/server/learning/live";
import { lastActiveCourseId } from "@/server/learning/progress";
import { listNoticesForStudent } from "@/server/portal/notices";
import { getStudentOverview } from "@/server/portal/overview";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [overview, notices, sessions, enrollments, lastId, featured] = await Promise.all([
    getStudentOverview(user.id),
    listNoticesForStudent(user.id, 6),
    listLiveSessionsForStudent(user.id),
    listEnrollments(user.id),
    lastActiveCourseId(user.id),
    getFeaturedSlug(),
  ]);
  const n = (v: number) => formatNumber(v, lang);
  const current = enrollments.find((e) => e.course.id === lastId) ?? enrollments[0];
  const continueHref = current ? `/learn/${encodeURIComponent(current.course.slug)}` : featured ? `/courses/${featured}` : "/courses";
  // The query already returns only upcoming and running sessions.
  const upcoming = sessions.filter((s) => !s.cancelled).slice(0, 2);
  const dayName = new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { weekday: "short", timeZone: "UTC" });
  const weekMinutes = overview.week.map((d) => Math.round(d.seconds / 60));
  const total = weekMinutes.reduce((a, b) => a + b, 0);

  return (
    <main className="space-y-5">
      <section className="stage flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-md p-6 sm:p-8">
        <div>
          <p className="mono text-brand-300">{t("portal.nav")}</p>
          <h1 className="mt-2 text-3xl sm:text-4xl">
            {t("portal.welcome")} {user.name.split(" ")[0]}
          </h1>
          <p className="mt-2 max-w-xl text-slate-300">{t("portal.welcomeSub")}</p>
        </div>
        <Link href={continueHref} className="btn-gloss">
          <Icon name="play" className="h-4 w-4" />
          {current ? t("portal.continue") : t("portal.start")}
        </Link>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t("portal.stat.courses")} value={n(overview.enrolled)} />
        <StatTile label={t("portal.stat.lessons")} value={n(overview.lessonsDone)} tone="blue" />
        <StatTile label={t("portal.stat.quiz")} value={overview.quizAverage === null ? "–" : `${n(overview.quizAverage)}%`} tone="green" />
        <StatTile label={t("portal.stat.graded")} value={n(overview.graded)} tone="amber" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Panel title={t("portal.week.title")} aside={<span className="mono text-slate-500">{t("portal.week.range")}</span>}>
          <BarChart
            summary={`${t("portal.week.summary")} ${n(total)} ${t("portal.week.minutes")}`}
            format={(v) => n(Math.round(v))}
            data={overview.week.map((d, i) => ({ label: dayName.format(d.day), value: weekMinutes[i], display: `${n(weekMinutes[i])} ${t("portal.week.minutes")}` }))}
          />
        </Panel>

        <Panel title={t("portal.notices.title")}>
          <ul className="space-y-3">
            {upcoming.map((s) => (
              <li key={s.id} className="rounded-sm border border-brand-200 bg-brand-50 p-3">
                <p className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-brand-700">{t("portal.notices.upcoming")}</span>
                  <span className="text-slate-500">{formatDateTime(s.startsAt, lang)}</span>
                </p>
                <Link href="/live" className="mt-1 block font-semibold hover:text-brand-700">
                  {s.title}
                </Link>
                <p className="text-xs text-slate-600">{s.courseTitle}</p>
              </li>
            ))}
            {notices.map((notice) => (
              <li key={notice.id} className="rounded-sm border border-slate-200 p-3">
                <p className="flex items-center justify-between gap-2 text-xs">
                  <span className={notice.kind === "LIVE" ? "font-semibold text-rose-600" : notice.kind === "UPDATE" ? "font-semibold text-amber-600" : "font-semibold text-slate-600"}>
                    {t(`portal.kind.${notice.kind}` as MessageKey)}
                  </span>
                  <span className="text-slate-500">{formatDate(notice.publishedAt, lang)}</span>
                </p>
                <p className="mt-1 font-semibold">{notice.title}</p>
                {notice.body ? <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{notice.body}</p> : null}
              </li>
            ))}
            {upcoming.length === 0 && notices.length === 0 ? <li className="text-sm text-slate-600">{t("portal.notices.empty")}</li> : null}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
