import { PortalShell } from "@/components/portal/Shell";
import type { SideNavItem } from "@/components/portal/SideNav";
import { db } from "@/lib/db";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { countUnseenEvents } from "@/server/security/events";
import { countOpenQuestions } from "@/server/study/questions";
import { countOpenReports } from "@/server/study/reports";
import { countOpenRequests } from "@/server/study/requests";

// Not indexed, and never cached across users.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  const t = getT(await getLang());
  const [pendingOrders, pendingGrading, openReports, openRequests, openQuestions, unseenEvents] = await Promise.all([
    db.order.count({ where: { status: "PENDING" } }),
    db.assignmentSubmission.count({ where: { status: "SUBMITTED" } }),
    countOpenReports(),
    countOpenRequests(),
    countOpenQuestions(),
    countUnseenEvents(),
  ]);
  const items: SideNavItem[] = [
    { href: "/admin", label: t("admin.nav.dashboard"), icon: "chart", exact: true },
    { href: "/admin/courses", label: t("admin.nav.courses"), icon: "book" },
    { href: "/admin/students", label: t("admin.nav.students"), icon: "users" },
    { href: "/admin/orders", label: t("admin.nav.orders"), icon: "card", badge: pendingOrders },
    { href: "/admin/coupons", label: t("admin.nav.coupons"), icon: "ticket" },
    { href: "/admin/assignments", label: t("admin.nav.assignments"), icon: "file", badge: pendingGrading },
    { href: "/admin/questions", label: t("admin.nav.questions"), icon: "mail", badge: openQuestions },
    { href: "/admin/reports", label: t("admin.nav.reports"), icon: "help", badge: openReports },
    { href: "/admin/requests", label: t("admin.nav.requests"), icon: "megaphone", badge: openRequests },
    { href: "/admin/notices", label: t("admin.nav.notices"), icon: "megaphone" },
    { href: "/admin/media", label: t("admin.nav.media"), icon: "image" },
    { href: "/admin/security", label: t("admin.nav.security"), icon: "shield", badge: unseenEvents },
    { href: "/admin/settings", label: t("admin.nav.settings"), icon: "settings" },
  ];
  return (
    <PortalShell
      navLabel={t("admin.menuLabel")}
      items={items}
      head={
        <div>
          <p className="mono text-amber-400">{t("admin.panelSub")}</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-2xl">{t("admin.panel")}</p>
        </div>
      }
      foot={<p className="rounded-sm border border-white/10 p-3 text-xs leading-relaxed text-slate-400">{t("admin.panelNote")}</p>}
    >
      {children}
    </PortalShell>
  );
}
