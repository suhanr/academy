import { PortalShell } from "@/components/portal/Shell";
import type { SideNavItem } from "@/components/portal/SideNav";
import { WeekStrip } from "@/components/portal/WeekStrip";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listMyCourses } from "@/server/portal/map";
import { countOpenAssignments } from "@/server/portal/overview";
import { lastSevenDays, learningStreak } from "@/server/portal/time";
import { onlyOn } from "@/server/site/mode";

// Per-user pages: never cached or indexed.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  await onlyOn("full", "/portal");
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [open, streak, week, courses] = await Promise.all([countOpenAssignments(user.id), learningStreak(user.id), lastSevenDays(user.id), listMyCourses(user.id)]);
  // Without a course an empty week has nothing to say; a free lesson watched this week does.
  const hasWeek = courses.length > 0 || week.some((d) => d.seconds > 0);
  const items: SideNavItem[] = [
    { href: "/dashboard", label: t("portal.nav.dashboard"), icon: "dashboard", exact: true },
    { href: "/dashboard/classroom", label: t("portal.nav.classroom"), icon: "video" },
    { href: "/dashboard/assignments", label: t("portal.nav.assignments"), icon: "file", badge: open },
    { href: "/live", label: t("portal.nav.live"), icon: "calendar" },
    { href: "/dashboard/notes", label: t("portal.nav.notes"), icon: "book" },
    { href: "/dashboard/certificates", label: t("portal.nav.certificates"), icon: "award" },
    { href: "/dashboard/profile", label: t("portal.nav.profile"), icon: "user" },
  ];
  const initial = (user.name.trim().charAt(0) || "?").toUpperCase();
  return (
    <PortalShell
      navLabel={t("portal.nav")}
      items={items}
      head={
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-brand-600 text-lg">{initial}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-[15px] text-white/65">{user.role === "ADMIN" ? t("nav.admin") : t("portal.nav")}</p>
          </div>
        </div>
      }
      foot={hasWeek ? <WeekStrip week={week} streak={streak} /> : undefined}
    >
      {children}
    </PortalShell>
  );
}
