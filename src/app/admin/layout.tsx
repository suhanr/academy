import { AdminPreviewBar } from "@/components/classes/PreviewBar";
import { PortalShell } from "@/components/portal/Shell";
import type { SideNavItem } from "@/components/portal/SideNav";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getAdminTodo } from "@/server/admin/queries";
import { countAdmissions } from "@/server/classes/admission";
import { countPendingSubmissions } from "@/server/portal/assignments";
import { countUnseenEvents } from "@/server/security/events";
import { getSite } from "@/server/site/mode";

// Not indexed, and never cached across users.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type T = ReturnType<typeof getT>;

/** The menu of the video academy. */
async function fullItems(t: T): Promise<SideNavItem[]> {
  const todo = await getAdminTodo();
  return [
    { href: "/admin", label: t("admin.nav.dashboard"), icon: "chart", exact: true },
    { href: "/admin/courses", label: t("admin.nav.courses"), icon: "book" },
    { href: "/admin/students", label: t("admin.nav.students"), icon: "users" },
    { href: "/admin/orders", label: t("admin.nav.orders"), icon: "card", badge: todo.orders },
    { href: "/admin/coupons", label: t("admin.nav.coupons"), icon: "ticket" },
    { href: "/admin/assignments", label: t("admin.nav.assignments"), icon: "file", badge: todo.grading },
    { href: "/admin/questions", label: t("admin.nav.questions"), icon: "mail", badge: todo.questions },
    { href: "/admin/reports", label: t("admin.nav.reports"), icon: "help", badge: todo.reports },
    { href: "/admin/requests", label: t("admin.nav.requests"), icon: "megaphone", badge: todo.requests },
    { href: "/admin/notices", label: t("admin.nav.notices"), icon: "megaphone" },
    { href: "/admin/media", label: t("admin.nav.media"), icon: "image" },
    { href: "/admin/security", label: t("admin.nav.security"), icon: "shield", badge: todo.alerts },
    { href: "/admin/settings", label: t("admin.nav.settings"), icon: "settings" },
  ];
}

/** The menu of the live classes. */
async function liveItems(t: T): Promise<SideNavItem[]> {
  const [admissions, grading, alerts] = await Promise.all([countAdmissions(), countPendingSubmissions("LIVE"), countUnseenEvents()]);
  return [
    { href: "/admin", label: t("class.adm.today"), icon: "dashboard", exact: true },
    { href: "/admin/admissions", label: t("class.adm.admissions"), icon: "card", badge: admissions.check },
    { href: "/admin/slots", label: t("class.adm.slots"), icon: "calendar" },
    { href: "/admin/learners", label: t("admin.nav.students"), icon: "users" },
    { href: "/admin/assignments", label: t("class.nav.homework"), icon: "file", badge: grading },
    { href: "/admin/notices", label: t("class.nav.notices"), icon: "megaphone" },
    { href: "/admin/syllabus", label: t("class.adm.course"), icon: "book" },
    { href: "/admin/coupons", label: t("admin.nav.coupons"), icon: "ticket" },
    { href: "/admin/security", label: t("admin.nav.security"), icon: "shield", badge: alerts },
    { href: "/admin/settings", label: t("admin.nav.settings"), icon: "settings" },
  ];
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  const t = getT(await getLang());
  const live = (await getSite()) === "live";
  const items = await (live ? liveItems(t) : fullItems(t));
  return (
    <PortalShell
      navLabel={t("admin.menuLabel")}
      items={items}
      head={
        <div>
          <p className="mono text-amber-400">{t(live ? "class.adm.panelSub" : "admin.panelSub")}</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-2xl">{t("admin.panel")}</p>
        </div>
      }
      foot={live ? undefined : <p className="rounded-sm border border-white/10 p-3 text-xs leading-relaxed text-slate-400">{t("admin.panelNote")}</p>}
    >
      <AdminPreviewBar />
      {children}
    </PortalShell>
  );
}
