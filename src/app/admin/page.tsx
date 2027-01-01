import type { Metadata } from "next";
import Link from "next/link";
import { LiveToday } from "@/components/classes/LiveToday";
import { WeekBars, type WeekBar } from "@/components/portal/Charts";
import { Panel } from "@/components/portal/Shell";
import { Icon, type IconName } from "@/components/ui/Icon";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getAdminTodo, getAdminTotals, getWeeklyFigures, listLatestEnrollments, listTopCourses, type AdminTodo } from "@/server/admin/queries";
import { friendlyAgo } from "@/server/portal/when";
import { getSite } from "@/server/site/mode";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())((await getSite()) === "live" ? "class.adm.today" : "admin.nav.dashboard") };
}

// In the order a trainer should take them: money first, then students who wait, then the rest.
const TODO: { key: keyof AdminTodo; href: string }[] = [
  { key: "orders", href: "/admin/orders?status=PENDING" },
  { key: "grading", href: "/admin/assignments" },
  { key: "questions", href: "/admin/questions" },
  { key: "reports", href: "/admin/reports" },
  { key: "requests", href: "/admin/requests" },
  { key: "alerts", href: "/admin/security" },
];

const QUICK: { key: MessageKey; href: string; icon: IconName }[] = [
  { key: "admin.courses.new", href: "/admin/courses/new", icon: "plus" },
  { key: "admin.notices.new", href: "/admin/notices", icon: "megaphone" },
  { key: "admin.cp.new", href: "/admin/coupons", icon: "ticket" },
  { key: "admin.asg.new", href: "/admin/assignments#new", icon: "file" },
];

export default async function AdminDashboardPage() {
  await requireAdminPage();
  if ((await getSite()) === "live") return <LiveToday />;
  const lang = await getLang();
  const t = getT(lang);
  const [todo, totals, weeks, top, latest] = await Promise.all([getAdminTodo(), getAdminTotals(), getWeeklyFigures(8), listTopCourses(5), listLatestEnrollments(6)]);
  const n = (v: number) => formatNumber(v, lang);
  const waiting = TODO.filter((item) => todo[item.key] > 0);

  const locale = lang === "bn" ? "bn-BD" : "en-GB";
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const months = weeks.map((w) => month.format(w.start));
  const bars = (value: (w: (typeof weeks)[number]) => number, display: (v: number) => string): WeekBar[] =>
    weeks.map((w, i) => ({
      key: w.start.toISOString(),
      day: day.format(w.start),
      // The month stands where it changes; under the first bar only when it has room there.
      month: (i === 0 ? months[1] === months[0] : months[i] !== months[i - 1]) ? months[i] : "",
      label: i === weeks.length - 1 ? t("portal2.home.thisWeek") : t("portal2.home.weekFrom").replace("{date}", full.format(w.start)),
      value: value(w),
      display: display(value(w)),
    }));
  const sum = (value: (w: (typeof weeks)[number]) => number) => weeks.reduce((s, w) => s + value(w), 0);
  const income = sum((w) => w.revenueBdt);
  const joined = sum((w) => w.students);
  const table = { tableLabel: t("portal2.home.table"), weekHead: t("portal2.home.week") };

  return (
    <main className="space-y-5">
      <section className="bg-ink p-6 text-white tb:p-8" aria-labelledby="todo-title">
        <h1 id="todo-title" className="jost text-[32px] leading-[1.2]! tb:text-[40px]">
          {t(waiting.length > 0 ? "portal2.todo.title" : "portal2.todo.clear")}
        </h1>
        {waiting.length === 0 ? (
          <p className="mt-2 text-[17px] leading-relaxed text-white/80">{t("portal2.todo.clearSub")}</p>
        ) : (
          <ul className="mt-5 border-b border-white/15">
            {waiting.map((item) => (
              <li key={item.key} className="border-t border-white/15">
                <Link href={item.href} className="flex min-h-14 items-center gap-4 py-2 text-[17px] leading-snug transition-colors hover:text-sky">
                  <span className="jost min-w-10 text-[28px] leading-none!">{n(todo[item.key])}</span>
                  <span className="min-w-0 flex-1">{t(`portal2.todo.${item.key}`)}</span>
                  <Icon name="arrowRight" className="h-5 w-5" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title={t("portal2.home.income")} aside={income > 0 ? <span className="text-[16px] text-slate-700">{t("portal2.home.eightWeeks").replace("{v}", formatBdt(income, lang))}</span> : null}>
          {income > 0 ? (
            <WeekBars
              data={bars((w) => w.revenueBdt, (v) => formatBdt(v, lang))}
              format={n}
              summary={t("portal2.home.incomeSummary").replace("{v}", formatBdt(income, lang))}
              valueHead={t("portal2.home.income")}
              {...table}
            />
          ) : (
            <p className="text-[16px] leading-relaxed text-slate-700">{t("portal2.home.noIncome")}</p>
          )}
        </Panel>
        <Panel title={t("portal2.home.joined")} aside={joined > 0 ? <span className="text-[16px] text-slate-700">{t("portal2.home.joinedWeeks").replace("{v}", n(joined))}</span> : null}>
          {joined > 0 ? (
            <WeekBars data={bars((w) => w.students, n)} format={n} summary={t("portal2.home.joinedSummary").replace("{v}", n(joined))} valueHead={t("portal2.home.joined")} {...table} />
          ) : (
            <p className="text-[16px] leading-relaxed text-slate-700">{t("portal2.home.noJoined")}</p>
          )}
        </Panel>
      </div>

      {top.length > 0 ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title={t("portal2.home.top")}>
            <ul className="divide-y divide-slate-200 border-t border-slate-200">
              {top.map((c) => (
                <li key={c.id} className="py-3 text-[16px] last:pb-0">
                  <Link href={`/admin/courses/${encodeURIComponent(c.id)}`} className="text-[17px] font-medium leading-snug underline-offset-4 hover:text-brand-700 hover:underline">
                    {c.title}
                  </Link>
                  <p className="mt-0.5 text-slate-700">
                    {t("portal2.home.studentsN").replace("{n}", n(c.students))}
                    {c.revenueBdt > 0 ? `, ${t("portal2.home.income")} ${formatBdt(c.revenueBdt, lang)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={t("portal2.home.latest")}>
            <ul className="divide-y divide-slate-200 border-t border-slate-200">
              {latest.map((e) => (
                <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3 text-[16px] last:pb-0">
                  <div className="min-w-0">
                    <Link href={`/admin/students/${encodeURIComponent(e.studentId)}`} className="text-[17px] font-medium leading-snug underline-offset-4 hover:text-brand-700 hover:underline">
                      {e.studentName}
                    </Link>
                    <p className="mt-0.5 text-slate-700">
                      {e.courseTitle} ({t(`portal2.source.${e.source}`)})
                    </p>
                  </div>
                  <span className="text-[15px] text-slate-600">{friendlyAgo(e.createdAt, lang)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : null}

      <Panel title={t("admin.ov.quick")}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {QUICK.map((q) => (
            <li key={q.key}>
              <Link href={q.href} className="flex min-h-14 items-center gap-3 border border-slate-300 px-4 text-[17px] transition-colors hover:border-brand-600 hover:text-brand-700">
                <Icon name={q.icon} className="h-4 w-4 text-brand-600" />
                {t(q.key)}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[16px] leading-relaxed text-slate-700">
          {t("portal2.home.totals").replace("{students}", n(totals.students)).replace("{courses}", n(totals.courses)).replace("{lessons}", n(totals.lessons)).replace("{income}", formatBdt(totals.revenueBdt, lang))}
        </p>
      </Panel>
    </main>
  );
}
