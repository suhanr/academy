import Link from "next/link";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";

// Not indexed, and never cached across users.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  const t = getT(await getLang());
  const linkClass = "whitespace-nowrap rounded-xl px-3.5 py-2 transition-colors hover:bg-white";
  return (
    <div className="mx-auto max-w-6xl p-3 sm:p-6">
      <nav aria-label={t("admin.menuLabel")} className="glass mb-8 flex gap-1 overflow-x-auto rounded-2xl p-1.5 text-sm font-medium">
        <Link href="/admin" className={linkClass}>
          {t("admin.nav.dashboard")}
        </Link>
        <Link href="/admin/courses" className={linkClass}>
          {t("admin.nav.courses")}
        </Link>
        <Link href="/admin/orders" className={linkClass}>
          {t("admin.nav.orders")}
        </Link>
        <Link href="/admin/students" className={linkClass}>
          {t("admin.nav.students")}
        </Link>
        <Link href="/admin/media" className={linkClass}>
          {t("admin.nav.media")}
        </Link>
        <Link href="/admin/settings" className={linkClass}>
          {t("admin.nav.settings")}
        </Link>
      </nav>
      {children}
    </div>
  );
}
