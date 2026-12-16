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

  const quick = [
    { label: t("admin.courses.new"), href: "/admin/courses/new", primary: true },
    { label: t("admin.nav.media"), href: "/admin/media", primary: false },
    { label: t("admin.nav.settings"), href: "/admin/settings", primary: false },
  ];

  return (
    <main className="space-y-8">
      <h1 className="text-3xl">{t("admin.dashboard.title")}</h1>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <li key={card.label}>
            <Link href={card.href} className="sheet block p-5 focus-visible:outline focus-visible:outline-2">
              <span className="block text-sm text-slate-600">{card.label}</span>
              <span className="mt-1 block font-display text-4xl">{formatNumber(card.value, lang)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        {quick.map((q) => (
          <Link key={q.href} href={q.href} className={q.primary ? "btn-gloss" : "inline-flex min-h-12 items-center rounded-[0.875rem] border border-slate-300 bg-white px-6 font-semibold transition-colors hover:bg-slate-50"}>
            {q.label}
          </Link>
        ))}
      </div>
    </main>
  );
}
