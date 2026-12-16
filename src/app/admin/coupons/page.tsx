import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Panel } from "@/components/portal/Shell";
import { formatBdt, formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { createCouponAction, deleteCouponAction, setCouponActiveAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { listCoupons } from "@/server/payments/coupons";

export default async function AdminCouponsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const [coupons, courses] = await Promise.all([listCoupons(), listCourseOptions()]);
  const errors = adminErrors(t);
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-5">
      <div>
        <h1 className="text-3xl">{t("admin.cp.title")}</h1>
        <p className="mt-2 max-w-2xl text-slate-600">{t("admin.cp.intro")}</p>
      </div>
      <div className="grid gap-5 xl:grid-cols-[2fr_3fr]">
        <Panel title={t("admin.cp.new")}>
          <AdminForm action={createCouponAction} submitLabel={t("admin.cp.create")} pendingLabel={t("admin.cp.creating")} successMessage={t("admin.cp.created")} errors={errors} resetOnSuccess>
            <AdminField id="c-code" name="code" label={t("admin.cp.fCode")} required maxLength={30} />
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField id="c-kind" name="kind" label={t("admin.cp.fKind")} kind="select" defaultValue="percent" options={[{ value: "percent", label: t("admin.cp.percent") }, { value: "amount", label: t("admin.cp.amount") }]} />
              <AdminField id="c-value" name="value" label={t("admin.cp.fValue")} kind="number" required />
            </div>
            <AdminField id="c-course" name="courseId" label={t("admin.cp.fCourse")} kind="select" defaultValue="" options={[{ value: "", label: t("admin.cp.anyCourse") }, ...courses.map((c) => ({ value: c.id, label: c.title }))]} />
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField id="c-max" name="maxUses" label={t("admin.cp.fMax")} kind="number" />
              <AdminField id="c-exp" name="expiresAt" label={t("admin.cp.fExpires")} kind="datetime" />
            </div>
          </AdminForm>
        </Panel>
        <Panel title={t("admin.cp.list")}>
          {coupons.length === 0 ? <p className="text-slate-600">{t("admin.cp.empty")}</p> : null}
          <ul className="divide-y divide-slate-100">
            {coupons.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2">
                    <span className="rounded-sm bg-ink px-2 py-0.5 font-mono text-sm tracking-wide text-white">{c.code}</span>
                    <span className="font-semibold">{c.percentOff !== null ? `${n(c.percentOff)}%` : formatBdt(c.amountOffBdt ?? 0, lang)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{c.active ? t("admin.cp.active") : t("admin.cp.inactive")}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.courseTitle ?? t("admin.cp.anyCourse")} · {t("admin.cp.uses")}: {n(c.uses)}
                    {c.maxUses !== null ? ` / ${n(c.maxUses)}` : ""}
                    {c.expiresAt ? ` · ${t("admin.cp.expires")}: ${formatDateTime(c.expiresAt, lang)}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <ActionButton action={setCouponActiveAction.bind(null, c.id, !c.active)} label={c.active ? t("admin.cp.disable") : t("admin.cp.enable")} pendingLabel={t("admin.cp.working")} errors={errors} ariaLabel={`${c.active ? t("admin.cp.disable") : t("admin.cp.enable")}: ${c.code}`} />
                  <ActionButton
                    action={deleteCouponAction.bind(null, c.id)}
                    label={t("admin.delete")}
                    pendingLabel={t("admin.deleting")}
                    errors={errors}
                    variant="danger"
                    confirmText={t("admin.confirmDelete")}
                    confirmLabel={t("admin.confirm")}
                    cancelLabel={t("admin.cancel")}
                    ariaLabel={`${t("admin.delete")}: ${c.code}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
