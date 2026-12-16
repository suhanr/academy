import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Panel } from "@/components/portal/Shell";
import { formatDate } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { createNoticeAction, deleteNoticeAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { listNoticesForAdmin, NOTICE_KINDS } from "@/server/portal/notices";

export default async function AdminNoticesPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const [notices, courses] = await Promise.all([listNoticesForAdmin(), listCourseOptions()]);
  const errors = adminErrors(t);
  return (
    <main className="space-y-5">
      <div>
        <h1 className="text-3xl">{t("admin.notices.title")}</h1>
        <p className="mt-2 max-w-2xl text-slate-600">{t("admin.notices.intro")}</p>
        {courses[0] ? (
          <Link href={`/admin/courses/${courses[0].id}/live`} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
            {t("admin.notices.live")}
          </Link>
        ) : null}
      </div>
      <div className="grid gap-5 xl:grid-cols-[2fr_3fr]">
        <Panel title={t("admin.notices.new")}>
          <AdminForm action={createNoticeAction} submitLabel={t("admin.notices.post")} pendingLabel={t("admin.notices.posting")} successMessage={t("admin.notices.posted")} errors={errors} resetOnSuccess>
            <AdminField id="n-title" name="title" label={t("admin.notices.fTitle")} required maxLength={200} />
            <AdminField id="n-body" name="body" label={t("admin.notices.fBody")} kind="textarea" rows={4} maxLength={3000} />
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField id="n-kind" name="kind" label={t("admin.notices.fKind")} kind="select" defaultValue="GENERAL" options={NOTICE_KINDS.map((k) => ({ value: k, label: t(`portal.kind.${k}` as MessageKey) }))} />
              <AdminField
                id="n-course"
                name="courseId"
                label={t("admin.notices.fCourse")}
                kind="select"
                defaultValue=""
                options={[{ value: "", label: t("admin.notices.allCourses") }, ...courses.map((c) => ({ value: c.id, label: c.title }))]}
              />
            </div>
          </AdminForm>
        </Panel>
        <Panel title={t("admin.notices.list")}>
          {notices.length === 0 ? <p className="text-slate-600">{t("admin.notices.empty")}</p> : null}
          <ul className="divide-y divide-slate-100">
            {notices.map((n) => (
              <li key={n.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    <span className="font-semibold text-brand-700">{t(`portal.kind.${n.kind}` as MessageKey)}</span> · {formatDate(n.publishedAt, lang)} · {n.courseTitle ?? t("admin.notices.allCourses")}
                  </p>
                  <p className="mt-0.5 font-semibold">{n.title}</p>
                  {n.body ? <p className="mt-1 line-clamp-2 text-sm text-slate-600">{n.body}</p> : null}
                </div>
                <ActionButton
                  action={deleteNoticeAction.bind(null, n.id)}
                  label={t("admin.delete")}
                  pendingLabel={t("admin.deleting")}
                  errors={errors}
                  variant="danger"
                  confirmText={t("admin.confirmDelete")}
                  confirmLabel={t("admin.confirm")}
                  cancelLabel={t("admin.cancel")}
                  ariaLabel={`${t("admin.delete")}: ${n.title}`}
                />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
