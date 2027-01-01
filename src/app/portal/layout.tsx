import { PortalShell } from "@/components/portal/Shell";
import type { SideNavItem } from "@/components/portal/SideNav";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { getPortal } from "@/server/classes/student";
import { countOpenAssignments } from "@/server/portal/overview";
import { onlyOn } from "@/server/site/mode";

// Per-user pages: never cached or indexed.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function LivePortalLayout({ children }: { children: React.ReactNode }) {
  await onlyOn("live", "/dashboard");
  const user = await requireUser();
  const t = getT(await getLang());
  const [{ slot }, open] = await Promise.all([getPortal(user.id), countOpenAssignments(user.id)]);
  // Before the payment is confirmed there is only the seat and the payment to see.
  const items: SideNavItem[] = [
    { href: "/portal", label: t(slot ? "class.nav.home" : "class.nav.pay"), icon: slot ? "dashboard" : "card", exact: true },
    ...(slot
      ? ([
          { href: "/portal/routine", label: t("class.nav.routine"), icon: "calendar" },
          { href: "/portal/homework", label: t("class.nav.homework"), icon: "file", badge: open },
          { href: "/portal/notices", label: t("class.nav.notices"), icon: "megaphone" },
        ] satisfies SideNavItem[])
      : []),
    { href: "/portal/profile", label: t("class.nav.profile"), icon: "user" },
  ];
  return (
    <PortalShell
      navLabel={t("class.nav.label")}
      items={items}
      head={
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-brand-600 text-lg">{(user.name.trim().charAt(0) || "?").toUpperCase()}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-[15px] text-white/65">{slot?.name ?? (user.role === "ADMIN" ? t("nav.admin") : t("class.nav.label"))}</p>
          </div>
        </div>
      }
    >
      {children}
    </PortalShell>
  );
}
