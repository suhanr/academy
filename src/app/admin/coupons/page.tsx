import type { Metadata } from "next";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { FORM, TOOLS } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { formatBdt, formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { createCouponAction, deleteCouponAction, setCouponActiveAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { listCoupons } from "@/server/payments/coupons";
import { isPast } from "@/server/portal/when";
import { getSite } from "@/server/site/mode";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.cp.title") };
}

type Coupon = Awaited<ReturnType<typeof listCoupons>>[number];

/** What a student would meet when typing the code now, not only the on/off switch. */
function stateOf(c: Coupon) {
  if (!c.active) return { key: "admin.cp.inactive", tone: "text-slate-600" } as const;
  if (c.expiresAt && isPast(c.expiresAt)) return { key: "portal2.cp.expired", tone: "text-amber-800" } as const;
  if (c.maxUses !== null && c.uses >= c.maxUses) return { key: "portal2.cp.usedUp", tone: "text-amber-800" } as const;
  return { key: "admin.cp.active", tone: "text-emerald-800" } as const;
}

export default async function AdminCouponsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const live = (await getSite()) === "live";
  const [coupons, courses] = await Promise.all([listCoupons(), listCourseOptions(live ? "LIVE" : "VIDEO")]);
  const errors = adminErrors(t);
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-5">
      <PageHead title={t("admin.cp.title")} intro={t(live ? "class.adm.couponIntro" : "admin.cp.intro")} />
      <div className="grid items-start gap-5 xl:grid-cols-[2fr_3fr]">
        <Panel title={t("admin.cp.new")}>
          <AdminForm action={createCouponAction} submitLabel={t("admin.cp.create")} pendingLabel={t("admin.cp.creating")} successMessage={t("admin.cp.created")} errors={errors} resetOnSuccess className={FORM}>
            <AdminField id="c-code" name="code" label={t("admin.cp.fCode")} required maxLength={30} />
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField id="c-kind" name="kind" label={t("admin.cp.fKind")} kind="select" defaultValue="percent" options={[{ value: "percent", label: t("admin.cp.percent") }, { value: "amount", label: t("admin.cp.amount") }]} />
              <AdminField id="c-value" name="value" label={t("admin.cp.fValue")} kind="number" required />
            </div>
            <AdminField id="c-course" name="courseId" label={t("admin.cp.fCourse")} kind="select" defaultValue="" options={[{ value: "", label: t("admin.cp.anyCourse") }, ...courses.map((c) => ({ value: c.id, label: c.title }))]} />
            <AdminField id="c-max" name="maxUses" label={t("admin.cp.fMax")} kind="number" />
            <AdminField id="c-exp" name="expiresAt" label={t("admin.cp.fExpires")} kind="datetime" />
          </AdminForm>
        </Panel>
        <Panel title={t("admin.cp.list")}>
          {coupons.length === 0 ? <p className="text-[16px] text-slate-700">{t("admin.cp.empty")}</p> : null}
          <ul className="divide-y divide-slate-200">
            {coupons.map((c) => {
              const state = stateOf(c);
              const toggle = t(c.active ? "admin.cp.disable" : "admin.cp.enable");
              return (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 py-5 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-60 text-[16px]">
                    <p className="flex flex-wrap items-baseline gap-x-3">
                      <span className="break-all font-mono text-[19px] font-semibold tracking-wide">{c.code}</span>
                      <span className={`font-medium ${state.tone}`}>{t(state.key)}</span>
                    </p>
                    <p className="mt-1 text-[17px]">{t("portal2.cp.off").replace("{v}", c.percentOff !== null ? `${n(c.percentOff)}%` : formatBdt(c.amountOffBdt ?? 0, lang))}</p>
                    <p className="text-slate-700">{c.courseTitle ?? t("admin.cp.anyCourse")}</p>
                    <p className="text-[15px] text-slate-600">
                      {t("admin.cp.uses")}: {n(c.uses)}
                      {c.maxUses !== null ? `/${n(c.maxUses)}` : ""}
                      {c.expiresAt ? `, ${t("admin.cp.expires")}: ${formatDateTime(c.expiresAt, lang)}` : ""}
                    </p>
                  </div>
                  <div className={TOOLS}>
                    <ActionButton action={setCouponActiveAction.bind(null, c.id, !c.active)} label={toggle} pendingLabel={t("admin.cp.working")} errors={errors} ariaLabel={`${toggle}: ${c.code}`} />
                    <ActionButton
                      action={deleteCouponAction.bind(null, c.id)}
                      label={t("admin.delete")}
                      pendingLabel={t("admin.deleting")}
                      errors={errors}
                      confirmText={t("admin.confirmDelete")}
                      confirmLabel={t("admin.confirm")}
                      cancelLabel={t("admin.cancel")}
                      ariaLabel={`${t("admin.delete")}: ${c.code}`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
