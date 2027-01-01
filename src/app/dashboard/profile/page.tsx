import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminForm } from "@/components/admin/AdminForm";
import { TOOLS } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { readSessionToken } from "@/server/auth/cookies";
import { requireUser } from "@/server/auth/guards";
import { describeUserAgent, listDevices, MAX_DEVICES } from "@/server/auth/session";
import { learnErrors } from "@/server/learning/error-key";
import { changePasswordAction, revokeDeviceAction, updateProfileAction } from "@/server/portal/actions";
import { listStudentOrders } from "@/server/portal/overview";
import { getSite } from "@/server/site/mode";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("portal.profile.title") };
}

const input = "block h-12 w-full border border-slate-300 bg-white px-3.5 text-[17px] focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";
const label = "mb-1.5 block text-[16px] font-medium";
const TONE = { PENDING: "text-amber-800", PAID: "text-emerald-800", CANCELLED: "text-slate-600" } as const;

export default async function ProfilePage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [orders, devices] = await Promise.all([listStudentOrders(user.id), listDevices(user.id, await readSessionToken())]);
  const errors = { ...learnErrors(t), "portal.error.wrongPassword": t("portal.error.wrongPassword"), "auth.weakPassword": t("auth.weakPassword"), "auth.tooManyAttempts": t("auth.tooManyAttempts") };
  return (
    <main className="space-y-5">
      <PageHead title={t("portal.profile.title")} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("portal2.profile.name")}>
          <AdminForm action={updateProfileAction} submitLabel={t("portal.profile.save")} pendingLabel={t("portal.profile.saving")} successMessage={t("portal.profile.saved")} errors={errors} className="space-y-5">
            <div>
              <label htmlFor="name" className={label}>
                {t("portal.profile.name")}
              </label>
              <input id="name" name="name" required maxLength={100} defaultValue={user.name} autoComplete="name" aria-describedby="name-hint" className={input} />
              <p id="name-hint" className="mt-1.5 text-[15px] text-slate-600">
                {t((await getSite()) === "live" ? "class.profile.nameHint" : "portal2.profile.nameHint")}
              </p>
            </div>
            <div>
              <p className={label}>{t("portal.profile.email")}</p>
              <p className="break-all text-[17px] text-slate-700">{user.email}</p>
            </div>
          </AdminForm>
        </Panel>
        <Panel title={t("portal.password.title")}>
          <AdminForm action={changePasswordAction} submitLabel={t("portal.password.save")} pendingLabel={t("portal.profile.saving")} successMessage={t("portal.password.saved")} errors={errors} resetOnSuccess className="space-y-5">
            <div>
              <label htmlFor="current" className={label}>
                {t("portal.password.current")}
              </label>
              <input id="current" name="current" type="password" required autoComplete="current-password" className={input} />
            </div>
            <div>
              <label htmlFor="next" className={label}>
                {t("portal.password.next")}
              </label>
              <input id="next" name="next" type="password" required minLength={8} autoComplete="new-password" aria-describedby="next-hint" className={input} />
              <p id="next-hint" className="mt-1.5 text-[15px] text-slate-600">
                {t("portal2.profile.passwordHint")}
              </p>
            </div>
          </AdminForm>
        </Panel>
      </div>

      {user.role === "ADMIN" ? (
        <Panel title={t("portal2.profile.security")}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-xl text-[16px] leading-relaxed text-slate-700">{t("portal2.profile.securityIntro")}</p>
            <Link href="/admin/security" className="btn-ink">
              <Icon name="shield" className="h-4 w-4" />
              {t("portal2.profile.securityOpen")}
            </Link>
          </div>
        </Panel>
      ) : null}

      <Panel title={t("devices.title")}>
        {/* The two-device rule is for students; admins may be signed in on more. */}
        {user.role === "ADMIN" ? null : <p className="mb-4 max-w-2xl text-[16px] leading-relaxed text-slate-700">{t("devices.intro").replace("{n}", formatNumber(MAX_DEVICES, lang))}</p>}
        <ul className="divide-y divide-slate-200 border-t border-slate-200">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-4 last:pb-0">
              <div className="min-w-0">
                <p className="text-[17px] font-medium">
                  {describeUserAgent(d.userAgent) || t("devices.unknown")}
                  {d.current ? <span className="font-normal text-brand-700"> ({t("devices.current")})</span> : null}
                </p>
                <p className="text-[15px] text-slate-600">
                  {t("portal2.profile.signedIn")}: {formatDateTime(d.createdAt, lang)}
                  {d.ip ? `, IP ${d.ip}` : ""}
                </p>
              </div>
              {d.current ? null : (
                <div className={TOOLS}>
                  <ActionButton action={revokeDeviceAction.bind(null, d.id)} label={t("devices.logout")} pendingLabel={t("learn.working")} errors={errors} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={t("portal.payments.title")}>
        {orders.length === 0 ? (
          <p className="text-[16px] text-slate-700">{t("portal.payments.empty")}</p>
        ) : (
          <table className="rtable w-full text-left text-[16px]">
            <caption className="sr-only">{t("portal.payments.title")}</caption>
            <thead className="text-[15px] text-slate-600">
              <tr className="border-b border-slate-300">
                <th scope="col" className="py-2 pr-4 font-normal">{t("portal.payments.course")}</th>
                <th scope="col" className="py-2 pr-4 font-normal">{t("portal.payments.amount")}</th>
                <th scope="col" className="py-2 pr-4 font-normal">{t("portal.payments.date")}</th>
                <th scope="col" className="py-2 font-normal">{t("portal.payments.status")}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-slate-200 align-top">
                  <td data-label="" className="py-3 pr-4 font-medium">{o.courseTitle}</td>
                  <td data-label={t("portal.payments.amount")} className="py-3 pr-4">
                    <span>{formatBdt(o.amountBdt, lang)}</span>
                    {o.discountBdt > 0 ? (
                      <span className="block text-[15px] text-slate-600">
                        {t("portal.payments.discount")} {formatBdt(o.discountBdt, lang)}
                        {o.couponCode ? ` (${o.couponCode})` : ""}
                      </span>
                    ) : null}
                  </td>
                  <td data-label={t("portal.payments.date")} className="py-3 pr-4 text-slate-700">{formatDate(o.paidAt ?? o.createdAt, lang)}</td>
                  <td data-label={t("portal.payments.status")} className={`py-3 font-medium ${TONE[o.status]}`}>{t(`portal.payments.${o.status}` as MessageKey)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </main>
  );
}
