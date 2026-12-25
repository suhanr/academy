import type { Metadata } from "next";
import { ActionButton } from "@/components/admin/ActionButton";
import { TOOLS } from "@/components/portal/list-style";
import { Empty, PageHead } from "@/components/portal/Shell";
import { formatDate } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { deleteRequestAction, setRequestStatusAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listRequestsForAdmin, REQUEST_STATUSES } from "@/server/study/requests";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.requests.title") };
}

const TONE: Record<(typeof REQUEST_STATUSES)[number], string> = { OPEN: "text-amber-800", PLANNED: "text-brand-700", DONE: "text-emerald-800", DECLINED: "text-slate-600" };

export default async function AdminRequestsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const requests = await listRequestsForAdmin();
  return (
    <main className="space-y-5">
      <PageHead title={t("admin.requests.title")} intro={t("admin.requests.intro")} />
      {requests.length === 0 ? <Empty>{t("admin.requests.empty")}</Empty> : null}
      <ul className="space-y-4">
        {requests.map((r) => (
          <li key={r.id} className="bg-white p-5 tb:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="break-words text-[20px] font-medium leading-snug">{r.title}</h2>
              <p className={`text-[16px] font-medium ${TONE[r.status]}`}>{t(`request.status.${r.status}` as MessageKey)}</p>
            </div>
            {r.details ? <p className="mt-3 whitespace-pre-line break-words border-l-4 border-brand-600 bg-paper p-4 text-[17px] leading-relaxed">{r.details}</p> : null}
            <p className="mt-2 break-words text-[15px] text-slate-600">
              {r.student.name} ({r.student.email}), {formatDate(r.createdAt, lang)}
            </p>
            <div className={`mt-4 ${TOOLS}`}>
              {REQUEST_STATUSES.filter((s) => s !== r.status).map((s) => (
                <ActionButton
                  key={s}
                  action={setRequestStatusAction.bind(null, r.id, s)}
                  label={t(`admin.requests.mark.${s}` as MessageKey)}
                  ariaLabel={`${t(`admin.requests.mark.${s}` as MessageKey)}: ${r.title}`}
                  pendingLabel={t("admin.working")}
                  errors={errors}
                />
              ))}
              <ActionButton
                action={deleteRequestAction.bind(null, r.id)}
                label={t("admin.reports.delete")}
                ariaLabel={`${t("admin.reports.delete")}: ${r.title}`}
                pendingLabel={t("admin.working")}
                confirmText={t("admin.requests.confirmDelete")}
                confirmLabel={t("admin.confirm")}
                cancelLabel={t("admin.cancel")}
                errors={errors}
              />
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
