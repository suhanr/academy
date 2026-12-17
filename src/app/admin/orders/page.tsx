import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { formatBdt, formatDateTime } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { cancelOrderAction, markOrderPaidAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listOrders, ORDER_STATUSES, type OrderStatusValue } from "@/server/admin/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** Only an exact enum value is accepted; anything else means "all orders". */
function parseStatus(raw: string | string[] | undefined): OrderStatusValue | undefined {
  return typeof raw === "string" ? ORDER_STATUSES.find((s) => s === raw) : undefined;
}

export default async function AdminOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const status = parseStatus((await searchParams).status);
  const orders = await listOrders(status);
  const errors = adminErrors(t);

  const statusLabel: Record<OrderStatusValue, string> = {
    PENDING: t("order.status.pending"),
    PAID: t("order.status.paid"),
    CANCELLED: t("order.status.cancelled"),
  };
  const filters: Array<{ value: OrderStatusValue | undefined; label: string; href: string }> = [
    { value: undefined, label: t("admin.orders.filterAll"), href: "/admin/orders" },
    ...ORDER_STATUSES.map((s) => ({ value: s, label: statusLabel[s], href: `/admin/orders?status=${s}` })),
  ];

  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-bold">{t("admin.orders.title")}</h1>
      <nav aria-label={t("admin.orders.filterLabel")} className="flex flex-wrap gap-2 text-sm">
        {filters.map((f) => {
          const active = f.value === status;
          return (
            <Link
              key={f.label}
              href={f.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-full border px-3 py-1 ${active ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 hover:bg-slate-100"}`}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>
      {orders.length === 0 ? (
        <p className="text-slate-700">{t("admin.orders.empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="rtable w-full sm:min-w-[48rem] text-left text-sm">
            <caption className="sr-only">{t("admin.orders.title")}</caption>
            <thead className="border-b border-slate-300">
              <tr>
                <th scope="col" className="p-2">{t("admin.orders.colDate")}</th>
                <th scope="col" className="p-2">{t("admin.orders.colStudent")}</th>
                <th scope="col" className="p-2">{t("admin.orders.colCourse")}</th>
                <th scope="col" className="p-2">{t("admin.orders.colAmount")}</th>
                <th scope="col" className="p-2">{t("admin.orders.colStatus")}</th>
                <th scope="col" className="p-2">{t("admin.orders.colGateway")}</th>
                <th scope="col" className="p-2">{t("admin.orders.colActions")}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const who = `${o.userEmail} / ${o.courseTitle}`;
                return (
                  <tr key={o.id} className="border-b border-slate-200 align-top">
                    <td data-label={t("admin.orders.colDate")} className="p-2 whitespace-nowrap">{formatDateTime(o.createdAt, lang)}</td>
                    <td data-label={t("admin.orders.colStudent")} className="p-2">
                      <span className="block font-medium">{o.userName}</span>
                      <span className="block break-all text-slate-600">{o.userEmail}</span>
                    </td>
                    <td data-label={t("admin.orders.colCourse")} className="p-2">{o.courseTitle}</td>
                    <td data-label={t("admin.orders.colAmount")} className="p-2 whitespace-nowrap">{formatBdt(o.amountBdt, lang)}</td>
                    <td data-label={t("admin.orders.colStatus")} className="p-2">{statusLabel[o.status]}</td>
                    <td data-label={t("admin.orders.colGateway")} className="p-2">{o.gateway}</td>
                    <td data-label="" className="p-2">
                      {o.status === "PENDING" ? (
                        <div className="flex flex-wrap gap-2">
                          <ActionButton
                            action={markOrderPaidAction.bind(null, o.id)}
                            label={t("admin.orders.markPaid")}
                            ariaLabel={`${t("admin.orders.markPaid")}: ${who}`}
                            pendingLabel={t("admin.working")}
                            variant="primary"
                            confirmText={t("admin.orders.confirmPaid")}
                            confirmLabel={t("admin.orders.confirmYes")}
                            cancelLabel={t("common.cancel")}
                            errors={errors}
                          />
                          <ActionButton
                            action={cancelOrderAction.bind(null, o.id)}
                            label={t("admin.orders.cancel")}
                            ariaLabel={`${t("admin.orders.cancel")}: ${who}`}
                            pendingLabel={t("admin.working")}
                            confirmText={t("admin.orders.confirmCancel")}
                            confirmLabel={t("admin.orders.confirmYes")}
                            cancelLabel={t("common.cancel")}
                            errors={errors}
                          />
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
