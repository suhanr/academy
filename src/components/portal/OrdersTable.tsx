import Link from "next/link";
import { formatBdt, formatDateTime } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { cancelOrderAction, markOrderPaidAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import type { AdminOrderRow } from "@/server/admin/queries";
import { ActButton } from "./Act";

const STATUS = {
  PENDING: { key: "order.status.pending", tone: "text-amber-800" },
  PAID: { key: "order.status.paid", tone: "text-emerald-800" },
  CANCELLED: { key: "order.status.cancelled", tone: "text-slate-600" },
} as const;

const button = "min-h-11 px-4 text-[16px] font-medium leading-snug transition-colors";

/** The trainer's order list. A waiting order is confirmed with one press; cancelling asks once more. */
export async function OrdersTable({ orders, showStudent = true }: { orders: AdminOrderRow[]; showStudent?: boolean }) {
  const lang = await getLang();
  const t = getT(lang);
  const act = { pendingLabel: t("admin.working"), errors: adminErrors(t) };
  const th = "py-3 pr-4 font-normal";
  return (
    <table className="rtable w-full text-left text-[16px]">
      <caption className="sr-only">{t("admin.orders.title")}</caption>
      <thead className="text-[15px] text-slate-600">
        <tr className="border-b border-slate-300">
          <th scope="col" className={th}>{t("admin.orders.colDate")}</th>
          {showStudent ? <th scope="col" className={th}>{t("admin.orders.colStudent")}</th> : null}
          <th scope="col" className={th}>{t("admin.orders.colCourse")}</th>
          <th scope="col" className={th}>{t("admin.orders.colAmount")}</th>
          <th scope="col" className={th}>{t("admin.orders.colStatus")}</th>
          <th scope="col" className="py-3 font-normal"><span className="sr-only">{t("admin.orders.colActions")}</span></th>
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => {
          const who = `${o.userEmail} / ${o.courseTitle}`;
          const fill = (text: string) => text.replace("{name}", o.userName).replace("{course}", o.courseTitle);
          return (
            <tr key={o.id} className="border-b border-slate-200 align-top">
              <td data-label={t("admin.orders.colDate")} className="py-4 pr-4 text-[15px] text-slate-700 sm:max-w-32">{formatDateTime(o.createdAt, lang)}</td>
              {showStudent ? (
                <td data-label={t("admin.orders.colStudent")} className="py-4 pr-4 sm:min-w-44 xl:min-w-60">
                  <Link href={`/admin/students/${encodeURIComponent(o.userId)}`} className="-my-2 block py-2 font-medium underline-offset-4 hover:text-brand-700 hover:underline">{o.userName}</Link>
                  <span className="block break-all text-[15px] text-slate-600">{o.userEmail}</span>
                </td>
              ) : null}
              <td data-label={t("admin.orders.colCourse")} className="py-4 pr-4">{o.courseTitle}</td>
              <td data-label={t("admin.orders.colAmount")} className="py-4 pr-4 sm:max-w-36">
                <span className="whitespace-nowrap font-medium">{formatBdt(o.amountBdt, lang)}</span>
                {o.discountBdt > 0 ? (
                  <span className="block text-[15px] text-slate-600">
                    {t("portal2.orders.coupon").replace("{code}", o.couponCode ?? "").replace("{amount}", formatBdt(o.discountBdt, lang))}
                  </span>
                ) : null}
              </td>
              <td data-label={t("admin.orders.colStatus")} className={`py-4 pr-4 font-medium sm:whitespace-nowrap ${STATUS[o.status].tone}`}>{t(STATUS[o.status].key)}</td>
              <td data-label="" className={o.status === "PENDING" ? "py-4" : "py-4 max-sm:hidden!"}>
                {o.status === "PENDING" ? (
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <ActButton action={markOrderPaidAction.bind(null, o.id)} label={t("admin.orders.markPaid")} ariaLabel={`${t("admin.orders.markPaid")}: ${who}`} done={fill(t("portal2.orders.paidDone"))} className={`${button} bg-brand-600 text-white hover:bg-brand-700`} {...act} />
                    <ActButton action={cancelOrderAction.bind(null, o.id)} confirm={{ yes: t("portal2.orders.cancelYes"), no: t("admin.cancel") }} label={t("admin.orders.cancel")} ariaLabel={`${t("admin.orders.cancel")}: ${who}`} done={fill(t("portal2.orders.cancelDone"))} className={`${button} border border-slate-300 bg-white hover:border-red-700 hover:text-red-800`} {...act} />
                  </div>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
