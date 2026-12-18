import Link from "next/link";
import { HeaderShell } from "@/components/HeaderShell";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";
import { logoutAction, setLanguageAction } from "@/server/auth/actions";
import { getCurrentUser } from "@/server/auth/guards";
import { getFeaturedSlug } from "@/server/home/featured";

// Logo on the left, "Menu" in the middle, the two account buttons on the right. Square plates,
// no borders: the bar reads as part of the page under it.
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
  const menuItem = "flex min-h-11 w-full items-center gap-3 px-3 text-left text-[15px] text-white/85 transition-colors hover:bg-white/10 hover:text-white";
  const initial = user ? (user.name.trim().charAt(0) || "?").toUpperCase() : "";

  const langForm = (
    <form action={setLanguageAction.bind(null, otherLang)}>
      <button type="submit" lang={otherLang} className="inline-flex h-[46px] cursor-pointer items-center gap-2 px-3 text-[15px] font-medium text-white/85 transition-colors hover:text-white">
        <Icon name="globe" className="h-4 w-4" />
        {t("lang.switch")}
      </button>
    </form>
  );

  return (
    <HeaderShell>
      <div className="flex items-center gap-2 px-page py-4 sm:gap-3">
        <Link href="/" className="flex min-w-0 shrink items-center gap-2 sm:gap-3 dt:flex-1">
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center bg-[rgb(114,114,114)] font-[family-name:var(--font-display)] text-xl leading-none text-white">
            \
          </span>
          <span className="truncate text-base font-medium tracking-[-0.01em] max-[340px]:hidden sm:text-xl">{t("brand.name")}</span>
        </Link>

        <details className="group order-last dt:order-none">
          <summary className="flex h-[46px] cursor-pointer items-center gap-2 px-2 text-base font-medium sm:px-3">
            <span className="group-open:hidden">{t("nav.menu")}</span>
            <Icon name="close" className="hidden h-5 w-5 group-open:block" />
          </summary>
          <div className="fixed inset-x-0 top-[var(--hdr,78px)] z-50 max-h-[calc(100dvh-var(--hdr,78px))] overflow-y-auto bg-ink px-page pb-8 pt-4">
            <nav aria-label="Main" className="border-b border-white/15">
              {nav.map((n, i) => (
                <Link key={n.href} href={n.href} className="group/link flex min-h-16 items-center justify-between gap-6 border-t border-white/15 py-3">
                  <span className="flex items-baseline gap-5">
                    <span className="label text-white/50">\0{i + 1}</span>
                    <span className="jost text-4xl transition-colors group-hover/link:text-sky tb:text-6xl">{n.label}</span>
                  </span>
                  <Icon name="arrowRight" className="h-5 w-5 text-sky transition-transform group-hover/link:translate-x-1" />
                </Link>
              ))}
            </nav>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {langForm}
              {user ? null : (
                <Link href="/login" className="btn-ghost tb:hidden">
                  <Icon name="user" className="h-4 w-4" />
                  {t("nav.student")}
                </Link>
              )}
            </div>
          </div>
        </details>

        <div className="ml-auto flex items-center gap-2 dt:ml-0 dt:flex-1 dt:justify-end">
          <div className="hidden dt:block">{langForm}</div>
          {user ? (
            <details className="group relative">
              <summary aria-label={t("nav.account")} className="flex h-[46px] cursor-pointer items-center gap-2 pl-1 pr-2">
                <span className="flex h-8 w-8 items-center justify-center bg-white text-sm font-semibold text-brand-600">{initial}</span>
                <Icon name="chevronDown" className="chevron h-4 w-4 text-white/70 transition-transform" />
              </summary>
              <div className="absolute right-0 z-50 mt-2 w-64 bg-ink p-1.5 shadow-lift ring-1 ring-white/15">
                <div className="border-b border-white/10 px-3 pb-2 pt-1.5">
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  <p className="truncate text-xs text-white/60">{user.email}</p>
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
              <Link href="/login" className="btn-ghost hidden tb:inline-flex">
                <Icon name="user" className="h-4 w-4" />
                {t("nav.student")}
              </Link>
              <Link href="/register" className="btn-light px-3! text-sm! sm:px-5! sm:text-base!">
                {t("nav.register")}
              </Link>
            </>
          )}
        </div>
      </div>
    </HeaderShell>
  );
}
