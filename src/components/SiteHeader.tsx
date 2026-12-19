import Link from "next/link";
import { HeaderShell } from "@/components/HeaderShell";
import { NavCard } from "@/components/NavCard";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";
import { logoutAction, setLanguageAction } from "@/server/auth/actions";
import { getCurrentUser } from "@/server/auth/guards";
import { getFeaturedSlug } from "@/server/home/featured";

// A small floating card: logo and name, one square button that opens the list of pages. The language switch
// and the account (or log in / register) sit at the foot of the opened card. Everything is square.
export async function SiteHeader() {
  const lang = await getLang();
  const t = getT(lang);
  const [user, featured] = await Promise.all([getCurrentUser(), getFeaturedSlug()]);
  const otherLang = lang === "bn" ? "en" : "bn";
  const courseHref = featured ? `/courses/${featured}` : "/courses";
  const nav = [
    { href: courseHref, label: t("nav.course") },
    { href: "/#method", label: t("nav.method") },
    { href: "/#faq", label: t("nav.faq") },
    { href: "/about", label: t("nav.about") },
    { href: "/live", label: t("nav.live") },
  ];
  const row = "flex min-h-11 w-full cursor-pointer items-center gap-3 px-3 text-left text-[15px] text-white/85 transition-colors hover:bg-white/8 hover:text-white";
  const initial = user ? (user.name.trim().charAt(0) || "?").toUpperCase() : "";

  const brand = (
    <Link href="/" className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center bg-[rgb(114,114,114)] font-[family-name:var(--font-display)] text-xl leading-none text-white">
        \
      </span>
      <span className="truncate text-lg font-medium tracking-[-0.01em]">{t("brand.name")}</span>
    </Link>
  );

  return (
    <HeaderShell>
      <NavCard brand={brand} items={nav} menuLabel={t("nav.menu")}>
        <form action={setLanguageAction.bind(null, otherLang)}>
          <button type="submit" lang={otherLang} className={row}>
            <Icon name="globe" className="h-4 w-4" />
            {t("lang.switch")}
          </button>
        </form>
        {user ? (
          <div className="border-t border-white/10">
            <div className="flex items-center gap-3 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center bg-white text-sm font-semibold text-brand-600">{initial}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs text-white/60">{user.email}</p>
              </div>
            </div>
            <Link href="/dashboard" className={row}>
              <Icon name="dashboard" className="h-4 w-4" />
              {t("nav.myLearning")}
            </Link>
            {user.role === "ADMIN" ? (
              <Link href="/admin" className={row}>
                <Icon name="shield" className="h-4 w-4" />
                {t("nav.admin")}
              </Link>
            ) : null}
            <form action={logoutAction}>
              <button type="submit" className={row}>
                <Icon name="logout" className="h-4 w-4" />
                {t("nav.logout")}
              </button>
            </form>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-3">
            <Link href="/login" className="btn-ghost justify-center">
              <Icon name="user" className="h-4 w-4" />
              {t("nav.student")}
            </Link>
            <Link href="/register" className="btn-light justify-center">
              {t("nav.register")}
            </Link>
          </div>
        )}
      </NavCard>
    </HeaderShell>
  );
}
