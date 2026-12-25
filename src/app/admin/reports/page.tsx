import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { ActButton } from "@/components/portal/Act";
import { TOOLS } from "@/components/portal/list-style";
import { Empty, PageHead } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { deleteReportAction, resolveReportAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listReports } from "@/server/study/reports";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.reports.title") };
}

export default async function AdminReportsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const reports = await listReports();
  const open = reports.filter((r) => r.status === "OPEN");
  const done = reports.filter((r) => r.status === "RESOLVED");

  const item = (r: (typeof reports)[number]) => (
    <li key={r.id} className="bg-white p-5 tb:p-6">
      <p className="text-[15px] text-slate-600">{r.lesson.courseTitle}</p>
      <h3 className="text-[20px] font-medium leading-snug">{r.lesson.title}</h3>
      <p className="mt-3 whitespace-pre-line break-words border-l-4 border-brand-600 bg-paper p-4 text-[17px] leading-relaxed">{r.message}</p>
      <p className="mt-2 break-words text-[15px] text-slate-600">
        {r.student.name} ({r.student.email}), {formatDateTime(r.createdAt, lang)}
      </p>
      <div className={`mt-4 ${TOOLS}`}>
        <Link href={`/admin/courses/${encodeURIComponent(r.lesson.courseId)}/lessons/${encodeURIComponent(r.lesson.id)}`} className="btn-ink">
          {t("portal2.reports.openLesson")}
          <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
        {r.status === "OPEN" ? (
          <ActButton
            action={resolveReportAction.bind(null, r.id)}
            label={t("admin.reports.resolve")}
            ariaLabel={`${t("admin.reports.resolve")}: ${r.lesson.title}`}
            pendingLabel={t("admin.working")}
            done={t("portal2.reports.done")}
            errors={errors}
            className="bg-brand-600 font-medium text-white transition-colors hover:bg-brand-700"
          />
        ) : null}
        <ActionButton
          action={deleteReportAction.bind(null, r.id)}
          label={t("admin.reports.delete")}
          ariaLabel={`${t("admin.reports.delete")}: ${r.lesson.title}`}
          pendingLabel={t("admin.working")}
          confirmText={t("admin.reports.confirmDelete")}
          confirmLabel={t("admin.confirm")}
          cancelLabel={t("admin.cancel")}
          errors={errors}
        />
      </div>
    </li>
  );

  return (
    <main className="space-y-5">
      <PageHead title={t("admin.reports.title")} intro={t("portal2.reports.intro")} />
      {open.length === 0 ? <Empty>{t("admin.reports.empty")}</Empty> : null}
      {open.length > 0 ? (
        <section aria-labelledby="open-title" className="space-y-4">
          <h2 id="open-title" className="text-[20px] font-medium">
            {t("admin.reports.open")} ({formatNumber(open.length, lang)})
          </h2>
          <ul className="space-y-4">{open.map(item)}</ul>
        </section>
      ) : null}
      {done.length > 0 ? (
        <details>
          <summary className="flex min-h-12 items-center gap-2 text-[18px] font-medium">
            {t("admin.reports.resolved")} ({formatNumber(done.length, lang)})
            <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
          </summary>
          <ul className="mt-3 space-y-4">{done.map(item)}</ul>
        </details>
      ) : null}
    </main>
  );
}
