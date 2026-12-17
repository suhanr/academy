import { ActionButton } from "@/components/admin/ActionButton";
import { Panel } from "@/components/portal/Shell";
import { formatDate, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { deleteRequestAction, setRequestStatusAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listRequestsForAdmin, REQUEST_STATUSES } from "@/server/study/requests";

export default async function AdminRequestsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const requests = await listRequestsForAdmin();
  return (
    <main className="space-y-5">
      <h1 className="text-3xl">{t("admin.requests.title")}</h1>
      <p className="text-slate-700">{t("admin.requests.intro")}</p>
      <Panel title={`${t("admin.requests.all")} (${formatNumber(requests.length, lang)})`}>
        {requests.length === 0 ? <p className="text-slate-600">{t("admin.requests.empty")}</p> : null}
        <ul className="space-y-4">
          {requests.map((r) => (
            <li key={r.id} className="rounded-sm border border-slate-200 p-4">
              <p className="text-xs text-slate-500">
                {formatDate(r.createdAt, lang)} · {r.student.name} ({r.student.email})
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 font-semibold">
                {r.title}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{t(`request.status.${r.status}` as MessageKey)}</span>
              </p>
              {r.details ? <p className="mt-2 whitespace-pre-line break-words rounded-sm bg-slate-50 p-3 text-sm">{r.details}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {REQUEST_STATUSES.filter((s) => s !== r.status).map((s) => (
                  <ActionButton
                    key={s}
                    action={setRequestStatusAction.bind(null, r.id, s)}
                    label={t(`admin.requests.mark.${s}` as MessageKey)}
                    pendingLabel={t("admin.working")}
                    errors={errors}
                  />
                ))}
                <ActionButton
                  action={deleteRequestAction.bind(null, r.id)}
                  label={t("admin.reports.delete")}
                  pendingLabel={t("admin.working")}
                  variant="danger"
                  confirmText={t("admin.requests.confirmDelete")}
                  confirmLabel={t("admin.course.deleteConfirm")}
                  cancelLabel={t("common.cancel")}
                  errors={errors}
                />
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </main>
  );
}
