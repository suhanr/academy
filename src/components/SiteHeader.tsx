import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { getLang, getT } from "@/lib/i18n";
import { logoutAction, setLanguageAction } from "@/server/auth/actions";
import { getCurrentUser } from "@/server/auth/guards";
import { getFeaturedSlug } from "@/server/home/featured";

// The bar sits on the night navy on every page, so the blue hero and the light pages under it
// read as chapters of one site.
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
  ];
  const link = "inline-flex min-h-10 items-center px-3 text-sm text-slate-300 transition-colors hover:text-white";
  const menuItem = "flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm text-slate-200 transition-colors hover:bg-white/5 hover:text-white";
  const initial = user ? (user.name.trim().charAt(0) || "?").toUpperCase() : "";

  const langForm = (
    <form action={setLanguageAction.bind(null, otherLang)}>
      <button type="submit" lang={otherLang} className={`${link} cursor-pointer gap-1.5`}>
        <Icon name="globe" className="h-4 w-4" />
        {t("lang.switch")}
      </button>
    </form>
  );

  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/10 bg-ink/90 text-white backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <LogoMark className="h-7 w-7" />
          <span className="font-[family-name:var(--font-display)] text-lg uppercase tracking-tight">{t("brand.name")}</span>
        </Link>

        <nav aria-label="Main" className="mx-auto hidden items-center lg:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={link}>
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
          <div className="hidden sm:block">{langForm}</div>
          {user ? (
            <details className="group relative">
              <summary aria-label={t("nav.account")} className="flex min-h-10 cursor-pointer items-center gap-2 py-1 pl-1 pr-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-brand-600 text-sm font-semibold text-white">{initial}</span>
                <Icon name="chevronDown" className="chevron h-4 w-4 text-slate-400 transition-transform" />
              </summary>
              <div className="absolute right-0 mt-2 w-64 rounded-sm border border-white/10 bg-slate-900 p-1.5 shadow-lift">
                <div className="border-b border-white/10 px-3 pb-2 pt-1.5">
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  <p className="truncate text-xs text-slate-400">{user.email}</p>
                </div>
                <div className="pt-1.5">
                  <Link href="/dashboard" className={menuItem}>
                    <Icon name="dashboard" className="h-4 w-4" />
                    {t("nav.myLearning")}
                  </Link>
                  {user.role === "ADMIN" ? (
                    <Link href="/admin" className={menuItem}>
                      <Icon name="shield" className="h-4 w-4" />
                      {t("nav.admin")}
                    </Link>
                  ) : null}
                  <div className="sm:hidden">{langForm}</div>
                  <form action={logoutAction}>
                    <button type="submit" className={`${menuItem} cursor-pointer`}>
                      <Icon name="logout" className="h-4 w-4" />
                      {t("nav.logout")}
                    </button>
                  </form>
                </div>
              </div>
            </details>
          ) : (
            <>
              <Link href="/login" className="hidden min-h-9 items-center gap-2 rounded-sm bg-white/10 px-3 text-sm text-white transition-colors hover:bg-white/15 sm:inline-flex">
                <Icon name="user" className="h-4 w-4" />
                {t("nav.student")}
              </Link>
              <Link href="/register" className="inline-flex min-h-9 items-center rounded-sm bg-white px-3.5 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-50">
                {t("nav.register")}
              </Link>
            </>
          )}

          <details className="group relative lg:hidden">
            <summary aria-label={t("nav.menu")} className="flex h-10 w-10 cursor-pointer items-center justify-center">
              <Icon name="menu" className="h-5 w-5 group-open:hidden" />
              <Icon name="close" className="hidden h-5 w-5 group-open:block" />
            </summary>
            <div className="fixed inset-x-0 top-14 max-h-[calc(100vh-3.5rem)] overflow-y-auto border-b border-white/10 bg-ink p-4">
              <nav aria-label="Mobile" className="divide-y divide-white/10">
                {nav.map((n) => (
                  <Link key={n.href} href={n.href} className="flex min-h-14 items-center justify-between font-[family-name:var(--font-display)] text-2xl uppercase">
                    {n.label}
                    <Icon name="arrowRight" className="h-5 w-5 text-brand-400" />
                  </Link>
                ))}
                {user ? null : (
                  <Link href="/login" className="flex min-h-14 items-center justify-between font-[family-name:var(--font-display)] text-2xl uppercase">
                    {t("nav.student")}
                    <Icon name="arrowRight" className="h-5 w-5 text-brand-400" />
                  </Link>
                )}
                <div className="pt-2 sm:hidden">{langForm}</div>
              </nav>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
