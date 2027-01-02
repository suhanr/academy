import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { CopyText } from "@/components/classes/CopyText";
import { SlotPicker } from "@/components/classes/SlotPicker";
import { ContactLines } from "@/components/ContactLines";
import { FORM } from "@/components/portal/list-style";
import { Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatBdt, formatDateTime, formatDay } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { bankRows, PAY_METHODS, payMethodKey } from "@/lib/pay";
import { describeWeekly } from "@/lib/schedule";
import { classFormErrors } from "@/server/classes/form-messages";
import { changeOrderAction, submitPaymentAction } from "@/server/classes/public-actions";
import type { PublicSlot } from "@/server/classes/slots";
import type { PortalOrder } from "@/server/classes/student";
import { getContact } from "@/server/settings/contact";
import { getPayTo } from "@/server/settings/pay-to";

const choice = "flex min-h-12 flex-1 cursor-pointer items-center justify-center border border-slate-300 px-4 text-[17px] font-medium transition-colors hover:border-slate-500 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-700 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-500";

/** What somebody sees between admission and the first class: the seat, how to pay, and the answer. */
export async function PayBox({ order, slots }: { order: PortalOrder; slots: PublicSlot[] }) {
  const lang = await getLang();
  const t = getT(lang);
  const [payTo, contact] = await Promise.all([getPayTo(), getContact()]);
  const methods = PAY_METHODS.filter((m) => payTo[m]);
  const errors = classFormErrors(t);
  const sent = order.trx !== null;
  const steps: MessageKey[] = ["class.pay.step1", "class.pay.step2", "class.pay.step3"];
  const at = sent ? 2 : 1;
  const lost = !sent && order.heldUntil !== null && order.heldUntil <= new Date();

  return (
    <div className="space-y-5">
      <section aria-labelledby="pay-title" className="bg-ink p-6 text-white tb:p-8">
        <h1 id="pay-title" className="jost text-[32px] leading-[1.25]! tb:text-[40px]">{t(sent ? "class.pay.waitTitle" : lost ? "class.pay.lostTitle" : "class.pay.title")}</h1>
        <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-white/85">
          {sent ? t("class.pay.waitBody") : lost ? t("class.pay.lostBody") : fill(t("class.pay.body"), { time: order.heldUntil ? formatDateTime(order.heldUntil, lang) : "" })}
        </p>
        <ol className="mt-6 grid gap-px bg-white/15 tb:grid-cols-3">
          {steps.map((key, i) => (
            <li key={key} aria-current={i === at ? "step" : undefined} className={`flex items-center gap-3 p-4 text-[16px] font-medium ${i === at ? "bg-brand-600" : "bg-[#101a2b] text-white/75"}`}>
              <Icon name={i < at ? "check" : i === at ? "arrowRight" : "clock"} className="h-4 w-4" />
              {t(key)}
            </li>
          ))}
        </ol>
      </section>

      {order.rejectedAt ? (
        <p role="alert" className="border-l-4 border-red-700 bg-red-50 p-5 text-[17px] leading-relaxed text-red-900">{t("class.pay.rejected")}</p>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
        {sent ? (
          <Panel title={t("class.pay.sentTitle")}>
            <dl className="grid gap-4 text-[17px] tb:grid-cols-2">
              {[
                [t("class.pay.method"), t(payMethodKey(order.method))],
                [t("class.pay.from"), order.from ?? ""],
                [t("class.pay.trx"), order.trx ?? ""],
                [t("class.pay.sentAt"), order.submittedAt ? formatDateTime(order.submittedAt, lang) : ""],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-[15px] text-slate-600">{name}</dt>
                  <dd className="mt-0.5 break-all font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-[16px] leading-relaxed text-slate-700">{t("class.pay.sentNote")}</p>
          </Panel>
        ) : methods.length === 0 ? (
          <Panel title={t("class.pay.howTitle")}>
            <p className="whitespace-pre-line text-[17px] leading-relaxed">{contact.payment || t("class.pay.noNumber")}</p>
            <ContactLines contact={contact} t={t} className="mt-4 text-[17px]" />
          </Panel>
        ) : (
          <Panel title={t("class.pay.howTitle")}>
            <ol className="space-y-5 text-[17px] leading-relaxed">
              <li>
                <p className="font-medium">{fill(t("class.pay.how1"), { amount: formatBdt(order.amountBdt, lang) })}</p>
                <ul className="mt-3 space-y-3">
                  {methods.map((m) =>
                    m === "bank" ? (
                      <li key={m} className="bg-paper px-4 py-3">
                        <p className="font-medium">{t("class.pay.bank")}</p>
                        <ul className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
                          {bankRows(payTo.bank).map((row, i) => (
                            <li key={i} className="py-2.5">
                              {row.label ? <span className="block text-[16px] text-slate-700">{row.label}</span> : null}
                              {row.copy ? <CopyText value={row.value} name={row.label} copy={t("class.pay.copy")} copied={t("class.pay.copied")} /> : <span translate="no" className="break-words font-medium">{row.value}</span>}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ) : (
                      <li key={m} className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-paper px-4 py-3">
                        <span className="w-16 font-medium">{t(payMethodKey(m))}</span>
                        <CopyText value={payTo[m]} name={t(payMethodKey(m))} copy={t("class.pay.copy")} copied={t("class.pay.copied")} />
                      </li>
                    ),
                  )}
                </ul>
                {contact.payment ? <p className="mt-3 whitespace-pre-line text-[16px] text-slate-700">{contact.payment}</p> : null}
              </li>
              <li>
                <p className="font-medium">{t("class.pay.how2")}</p>
                <div className="mt-3">
                  <AdminForm action={submitPaymentAction} submitLabel={t("class.pay.submit")} pendingLabel={t("auth.pleaseWait")} errors={errors} className={FORM}>
                    <fieldset>
                      <legend className="mb-1.5 text-[16px] font-medium">{t("class.pay.method")}</legend>
                      <div className="grid grid-cols-2 gap-3 tb:auto-cols-fr tb:grid-flow-col tb:grid-cols-none">
                        {methods.map((m, i) => (
                          <label key={m} className={choice}>
                            <input type="radio" name="method" value={m} required defaultChecked={i === 0} className="sr-only min-h-0!" />
                            {t(payMethodKey(m))}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <AdminField id="pay-from" name="from" label={t("class.pay.fromLabel")} hint={methods.includes("bank") ? t("class.pay.fromHint") : undefined} kind="tel" required maxLength={30} />
                    <AdminField id="pay-trx" name="trx" label={t("class.pay.trx")} hint={t("class.pay.trxHint")} required maxLength={40} />
                  </AdminForm>
                </div>
              </li>
            </ol>
          </Panel>
        )}

        <div className="space-y-5">
          <Panel title={t("class.pay.seat")}>
            <p className="text-[19px] font-medium leading-snug">{describeWeekly(order.weekly, lang)}</p>
            <p className="mt-1 text-[16px] leading-relaxed text-slate-700">
              {order.slotName}
              {order.first ? <span className="block">{fill(t("class.slot.starts"), { date: formatDay(order.first, lang) })}</span> : null}
            </p>
            <dl className="mt-4 border-t border-slate-200 pt-4 text-[17px]">
              <div className="flex justify-between gap-4">
                <dt>{t("class.pay.fee")}</dt>
                <dd className="font-medium">{formatBdt(order.amountBdt + order.discountBdt, lang)}</dd>
              </div>
              {order.discountBdt > 0 ? (
                <>
                  <div className="mt-1 flex justify-between gap-4 text-emerald-800">
                    <dt>{fill(t("class.pay.discount"), { code: order.couponCode ?? "" })}</dt>
                    <dd className="font-medium">-{formatBdt(order.discountBdt, lang)}</dd>
                  </div>
                  <div className="mt-2 flex justify-between gap-4 border-t border-slate-200 pt-2 font-medium">
                    <dt>{t("class.pay.total")}</dt>
                    <dd>{formatBdt(order.amountBdt, lang)}</dd>
                  </div>
                </>
              ) : null}
            </dl>
            {!sent && order.discountBdt === 0 ? (
              <details className="mt-4">
                <summary className="flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700">
                  {t("class.pay.haveCoupon")}
                  <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
                </summary>
                <AdminForm action={changeOrderAction} submitLabel={t("class.pay.useCoupon")} pendingLabel={t("auth.pleaseWait")} errors={errors} className={FORM}>
                  <input type="hidden" name="slot" value={order.slotId} />
                  <AdminField id="pay-coupon" name="coupon" label={t("class.pay.coupon")} required maxLength={40} />
                </AdminForm>
              </details>
            ) : null}
          </Panel>
          {slots.some((s) => s.id !== order.slotId && s.seatsLeft > 0) ? (
            <Panel>
              <details open={lost}>
                <summary className="flex min-h-11 items-center justify-between gap-2 text-[17px] font-medium">
                  {t("class.pay.changeSlot")}
                  <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
                </summary>
                <div className="mt-3">
                  <AdminForm action={changeOrderAction} submitLabel={t("class.pay.changeSubmit")} pendingLabel={t("auth.pleaseWait")} errors={errors} className="space-y-4">
                    <SlotPicker slots={slots} chosen={order.slotId} lang={lang} t={t} />
                  </AdminForm>
                </div>
              </details>
            </Panel>
          ) : null}
          {contact.phone || contact.email ? (
            <Panel title={t("class.pay.help")}>
              <ContactLines contact={contact} t={t} className="text-[16px]" />
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
