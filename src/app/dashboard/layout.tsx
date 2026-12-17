import { PortalShell } from "@/components/portal/Shell";
import type { SideNavItem } from "@/components/portal/SideNav";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { countOpenAssignments } from "@/server/portal/overview";
import { lastSevenDays, learningStreak } from "@/server/portal/time";

// Per-user pages: never cached or indexed.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [open, streak, week] = await Promise.all([countOpenAssignments(user.id), learningStreak(user.id), lastSevenDays(user.id)]);
  const items: SideNavItem[] = [
    { href: "/dashboard", label: t("portal.nav.dashboard"), icon: "dashboard", exact: true },
    { href: "/dashboard/classroom", label: t("portal.nav.classroom"), icon: "video" },
    { href: "/dashboard/assignments", label: t("portal.nav.assignments"), icon: "file", badge: open },
    { href: "/dashboard/notes", label: t("portal.nav.notes"), icon: "book" },
    { href: "/dashboard/certificates", label: t("portal.nav.certificates"), icon: "award" },
    { href: "/live", label: t("portal.nav.live"), icon: "calendar" },
    { href: "/dashboard/profile", label: t("portal.nav.profile"), icon: "user" },
  ];
  const initial = (user.name.trim().charAt(0) || "?").toUpperCase();
  return (
    <PortalShell
      navLabel={t("portal.nav")}
      items={items}
      head={
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-brand-600 text-lg">{initial}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-xs text-brand-300">{user.role === "ADMIN" ? t("nav.admin") : t("portal.nav")}</p>
          </div>
        </div>
      }
      foot={
        <div className="rounded-sm border border-white/10 p-3">
          <p className="flex items-center justify-between gap-2 text-xs text-slate-400">
            {t("portal.streak")}
            <span className="inline-flex items-center gap-1 text-amber-400">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                <path d="M12 22c4 0 7-2.7 7-6.5 0-3-2-5.5-3.5-7C15 10.5 14 11 13 11c0-3-1.5-6-4-8 .5 3-1 5.5-2.5 7.5S5 13 5 15.5C5 19.3 8 22 12 22Z" />
              </svg>
              {streak > 0 ? `${formatNumber(streak, lang)} ${t("portal.streakDays")}` : ""}
            </span>
          </p>
          <div className="mt-3 grid grid-cols-7 gap-1.5" aria-hidden="true">
            {week.map((d) => (
              <span key={d.day.toISOString()} className={`h-1.5 rounded-full ${d.seconds > 0 ? "bg-brand-500" : "bg-white/10"}`} />
            ))}
          </div>
          {streak === 0 ? <p className="mt-2 text-xs text-slate-500">{t("portal.streakNone")}</p> : null}
        </div>
      }
    >
      {children}
    </PortalShell>
  );
}
