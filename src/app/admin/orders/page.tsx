import type { Metadata } from "next";
import { FilterLinks, hrefWith, Pager, readList, SearchBox } from "@/components/portal/ListTools";
import { OrdersTable } from "@/components/portal/OrdersTable";
import { Empty, PageHead } from "@/components/portal/Shell";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listOrders, ORDER_STATUSES, PAGE_SIZE, type OrderStatusValue } from "@/server/admin/queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.orders.title") };
}

const LABEL = { PENDING: "order.status.pending", PAID: "order.status.paid", CANCELLED: "order.status.cancelled" } as const;

/** Only an exact enum value is accepted; anything else means "all orders". */
function parseStatus(raw: string | string[] | undefined): OrderStatusValue | undefined {
  return typeof raw === "string" ? ORDER_STATUSES.find((s) => s === raw) : undefined;
}

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireAdminPage();
  const t = getT(await getLang());
  const params = await searchParams;
  const status = parseStatus(params.status);
  const { q, page } = readList(params);
  const { rows, total } = await listOrders({ status, q, page });
  const path = "/admin/orders";

  return (
    <main className="space-y-5">
      <PageHead title={t("admin.orders.title")} intro={t("portal2.orders.intro")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterLinks
          label={t("admin.orders.filterLabel")}
          items={[
            { label: t("admin.orders.filterAll"), href: hrefWith(path, { q }), active: !status },
            ...ORDER_STATUSES.map((s) => ({ label: t(LABEL[s]), href: hrefWith(path, { status: s, q }), active: s === status })),
          ]}
        />
        <SearchBox path={path} q={q} label={t("portal2.orders.search")} keep={{ status }} />
      </div>
      {rows.length === 0 ? (
        <Empty>{t(q ? "portal2.list.noMatch" : status === "PENDING" ? "portal2.orders.nonePending" : "admin.orders.empty")}</Empty>
      ) : (
        <div className="sm:bg-white sm:px-6 sm:pb-3">
          <OrdersTable orders={rows} />
        </div>
      )}
      <Pager path={path} page={page} total={total} size={PAGE_SIZE} keep={{ status, q }} />
    </main>
  );
}
