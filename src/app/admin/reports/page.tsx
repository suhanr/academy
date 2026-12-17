import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { Panel } from "@/components/portal/Shell";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { deleteReportAction, resolveReportAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listReports } from "@/server/study/reports";

export default async function AdminReportsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const reports = await listReports();
  const open = reports.filter((r) => r.status === "OPEN");
  const done = reports.filter((r) => r.status === "RESOLVED");

  const item = (r: (typeof reports)[number]) => (
    <li key={r.id} className="rounded-sm border border-slate-200 p-4">
      <p className="text-xs text-slate-500">
        {r.lesson.courseTitle} · {formatDateTime(r.createdAt, lang)}
      </p>
      <p className="mt-1 font-semibold">
        <Link href={`/admin/courses/${encodeURIComponent(r.lesson.courseId)}/lessons/${encodeURIComponent(r.lesson.id)}`} className="text-brand-700 hover:underline">
          {r.lesson.title}
        </Link>{" "}
        <span className="font-normal text-slate-600">
          · {r.student.name} ({r.student.email})
        </span>
      </p>
      <p className="mt-3 max-h-48 overflow-y-auto whitespace-pre-line break-words rounded-sm bg-slate-50 p-3 text-sm">{r.message}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {r.status === "OPEN" ? (
          <ActionButton action={resolveReportAction.bind(null, r.id)} label={t("admin.reports.resolve")} pendingLabel={t("admin.working")} variant="primary" errors={errors} />
        ) : null}
        <ActionButton
          action={deleteReportAction.bind(null, r.id)}
          label={t("admin.reports.delete")}
          pendingLabel={t("admin.working")}
          variant="danger"
          confirmText={t("admin.reports.confirmDelete")}
          confirmLabel={t("admin.course.deleteConfirm")}
          cancelLabel={t("common.cancel")}
          errors={errors}
        />
      </div>
    </li>
  );

  return (
    <main className="space-y-5">
      <h1 className="text-3xl">{t("admin.reports.title")}</h1>
      <Panel title={`${t("admin.reports.open")} (${formatNumber(open.length, lang)})`}>
        {open.length === 0 ? <p className="text-slate-600">{t("admin.reports.empty")}</p> : <ul className="space-y-4">{open.map(item)}</ul>}
      </Panel>
      {done.length > 0 ? (
        <Panel title={`${t("admin.reports.resolved")} (${formatNumber(done.length, lang)})`}>
          <ul className="space-y-4">{done.map(item)}</ul>
        </Panel>
      ) : null}
    </main>
  );
}
