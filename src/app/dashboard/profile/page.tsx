import { ActionButton } from "@/components/admin/ActionButton";
import { AdminForm } from "@/components/admin/AdminForm";
import { Panel } from "@/components/portal/Shell";
import { formatBdt, formatDate, formatDateTime } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { readSessionToken } from "@/server/auth/cookies";
import { requireUser } from "@/server/auth/guards";
import { describeUserAgent, listDevices, MAX_DEVICES } from "@/server/auth/session";
import { learnErrors } from "@/server/learning/error-key";
import { changePasswordAction, revokeDeviceAction, updateProfileAction } from "@/server/portal/actions";
import { listStudentOrders } from "@/server/portal/overview";

export const metadata = { title: "Profile" };

const input = "block w-full rounded-sm border border-slate-300 bg-white px-3.5 py-2.5 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";

export default async function ProfilePage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [orders, devices] = await Promise.all([listStudentOrders(user.id), listDevices(user.id, await readSessionToken())]);
  const errors = { ...learnErrors(t), "portal.error.wrongPassword": t("portal.error.wrongPassword"), "auth.weakPassword": t("auth.weakPassword") };
  const statusTone = { PENDING: "text-amber-700", PAID: "text-emerald-700", CANCELLED: "text-slate-500" } as const;
  return (
    <main className="space-y-5">
      <h1 className="text-3xl">{t("portal.profile.title")}</h1>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("portal.profile.title")}>
          <AdminForm action={updateProfileAction} submitLabel={t("portal.profile.save")} pendingLabel={t("portal.profile.saving")} successMessage={t("portal.profile.saved")} errors={errors}>
            <div className="space-y-1">
              <label htmlFor="name" className="block text-sm font-medium">
                {t("portal.profile.name")}
              </label>
              <input id="name" name="name" required maxLength={100} defaultValue={user.name} autoComplete="name" className={input} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">{t("portal.profile.email")}</p>
              <p className="rounded-sm bg-slate-50 px-3.5 py-2.5 text-slate-700">{user.email}</p>
            </div>
          </AdminForm>
        </Panel>
        <Panel title={t("portal.password.title")}>
          <AdminForm action={changePasswordAction} submitLabel={t("portal.password.save")} pendingLabel={t("portal.profile.saving")} successMessage={t("portal.password.saved")} errors={errors} resetOnSuccess>
            <div className="space-y-1">
              <label htmlFor="current" className="block text-sm font-medium">
                {t("portal.password.current")}
              </label>
              <input id="current" name="current" type="password" required autoComplete="current-password" className={input} />
            </div>
            <div className="space-y-1">
              <label htmlFor="next" className="block text-sm font-medium">
                {t("portal.password.next")}
              </label>
              <input id="next" name="next" type="password" required minLength={8} autoComplete="new-password" aria-describedby="next-hint" className={input} />
              <p id="next-hint" className="text-xs text-slate-500">
                {t("portal.password.help")}
              </p>
            </div>
          </AdminForm>
        </Panel>
      </div>

      <Panel title={t("devices.title")}>
        <p className="mb-3 text-sm text-slate-600">{t("devices.intro").replace("{n}", String(MAX_DEVICES))}</p>
        <ul className="space-y-2">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-slate-200 p-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {describeUserAgent(d.userAgent) || t("devices.unknown")}
                  {d.current ? <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">{t("devices.current")}</span> : null}
                </p>
                <p className="text-xs text-slate-500">
                  {d.ip ? `${d.ip} · ` : ""}
                  {formatDateTime(d.createdAt, lang)}
                </p>
              </div>
              {d.current ? null : (
                <ActionButton action={revokeDeviceAction.bind(null, d.id)} label={t("devices.logout")} pendingLabel={t("learn.working")} errors={errors} />
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={t("portal.payments.title")}>
        {orders.length === 0 ? (
          <p className="text-slate-600">{t("portal.payments.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="rtable w-full sm:min-w-[36rem] text-left text-sm">
              <thead className="mono text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-4 font-normal">{t("portal.payments.course")}</th>
                  <th className="py-2 pr-4 font-normal">{t("portal.payments.amount")}</th>
                  <th className="py-2 pr-4 font-normal">{t("portal.payments.discount")}</th>
                  <th className="py-2 pr-4 font-normal">{t("portal.payments.date")}</th>
                  <th className="py-2 font-normal">{t("portal.payments.status")}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-slate-100">
                    <td data-label="" className="py-3 pr-4 font-medium">{o.courseTitle}</td>
                    <td data-label={t("portal.payments.amount")} className="py-3 pr-4 tabular-nums">{formatBdt(o.amountBdt, lang)}</td>
                    <td data-label={t("portal.payments.discount")} className="py-3 pr-4 tabular-nums text-slate-600">{o.discountBdt > 0 ? `${formatBdt(o.discountBdt, lang)}${o.couponCode ? ` (${o.couponCode})` : ""}` : "–"}</td>
                    <td data-label={t("portal.payments.date")} className="py-3 pr-4 text-slate-600">{formatDate(o.paidAt ?? o.createdAt, lang)}</td>
                    <td data-label={t("portal.payments.status")} className={`py-3 font-semibold ${statusTone[o.status]}`}>{t(`portal.payments.${o.status}` as MessageKey)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </main>
  );
}
