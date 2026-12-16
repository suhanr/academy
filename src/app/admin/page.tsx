import Link from "next/link";
import { ComboChart } from "@/components/portal/Charts";
import { StatTile, Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getAdminOverview } from "@/server/admin/queries";

export default async function AdminDashboardPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const ov = await getAdminOverview();
  const n = (v: number) => formatNumber(v, lang);
  const monthName = new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { month: "long", timeZone: "UTC" });
  const quick = [
    { label: t("admin.courses.new"), href: "/admin/courses/new", icon: "plus" as const },
    { label: t("admin.notices.new"), href: "/admin/notices", icon: "megaphone" as const },
    { label: t("admin.cp.new"), href: "/admin/coupons", icon: "ticket" as const },
    { label: t("admin.asg.new"), href: "/admin/assignments", icon: "file" as const },
  ];

  return (
    <main className="space-y-5">
      <h1 className="sr-only">{t("admin.dashboard.title")}</h1>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label={t("admin.ov.revenue")} value={formatBdt(ov.revenueBdt, lang)} tone="blue" />
        <StatTile label={t("admin.ov.students")} value={n(ov.students)} />
        <StatTile label={t("admin.ov.content")} value={`${n(ov.courses)} / ${n(ov.lessons)}`} tone="amber" />
        <StatTile label={t("admin.ov.grading")} value={n(ov.pendingGrading)} tone="rose" />
      </div>

      <Panel title={t("admin.ov.chart")}>
        <ComboChart
          summary={t("admin.ov.chartSummary")}
          barLegend={t("admin.ov.chartBar")}
          lineLegend={t("admin.ov.chartLine")}
          formatBar={(v) => n(Math.round(v))}
          formatLine={(v) => n(Math.round(v * 10) / 10)}
          data={ov.months.map((m) => ({
            label: monthName.format(m.month),
            bar: m.revenueBdt,
            line: m.enrollments,
            barDisplay: formatBdt(m.revenueBdt, lang),
            lineDisplay: n(m.enrollments),
          }))}
        />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-[2fr_3fr]">
        <Panel title={t("admin.ov.pendingOrders")}>
          <p className="font-[family-name:var(--font-display)] text-5xl">{n(ov.pendingOrders)}</p>
          <Link href="/admin/orders?status=PENDING" className="btn-ink mt-5">
            {t("admin.nav.orders")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </Panel>
        <Panel title={t("admin.ov.quick")}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {quick.map((q) => (
              <li key={q.href + q.label}>
                <Link href={q.href} className="flex min-h-14 items-center gap-3 rounded-sm border border-slate-200 px-4 transition-colors hover:border-brand-600 hover:text-brand-700">
                  <Icon name={q.icon} className="h-4 w-4 text-brand-600" />
                  {q.label}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
