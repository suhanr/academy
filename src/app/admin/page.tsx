import Link from "next/link";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { getAdminStats } from "@/server/admin/queries";
import { requireAdminPage } from "@/server/admin/page-guard";

export default async function AdminDashboardPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const stats = await getAdminStats();
  const cards = [
    { label: t("admin.stats.courses"), value: stats.courses, href: "/admin/courses" },
    { label: t("admin.stats.publishedCourses"), value: stats.publishedCourses, href: "/admin/courses" },
    { label: t("admin.stats.students"), value: stats.students, href: "/admin/students" },
    { label: t("admin.stats.pendingOrders"), value: stats.pendingOrders, href: "/admin/orders?status=PENDING" },
  ];

  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-bold">{t("admin.dashboard.title")}</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <li key={card.label}>
            <Link
              href={card.href}
              className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-600 focus-visible:outline focus-visible:outline-2"
            >
              <span className="block text-sm text-slate-600">{card.label}</span>
              <span className="block text-3xl font-bold">{formatNumber(card.value, lang)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
