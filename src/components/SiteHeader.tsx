import Link from "next/link";
import { HeaderShell } from "@/components/HeaderShell";
import { MenuPanel } from "@/components/MenuPanel";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";
import { logoutAction, setLanguageAction } from "@/server/auth/actions";
import { getCurrentUser } from "@/server/auth/guards";
import { getFeaturedSlug } from "@/server/home/featured";
import { getBrand, getSite } from "@/server/site/mode";

// Logo on the left, "Menu" in the middle, the two account buttons on the right. Square plates,
// no borders: the bar reads as part of the page under it.
export async function SiteHeader() {
  const lang = await getLang();
  const t = getT(lang);
  const site = await getSite();
  const live = site === "live";
  const [user, featured, brand] = await Promise.all([getCurrentUser(), live ? null : getFeaturedSlug(), getBrand(lang)]);
  const otherLang = lang === "bn" ? "en" : "bn";
  const courseHref = featured ? `/courses/${featured}` : "/courses";
  const num = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", { minimumIntegerDigits: 2 });
  const nav = (
    live
      ? [
          { href: "/#syllabus", label: t("class.site.syllabus") },
          { href: "/#slots", label: t("class.site.slots") },
          { href: "/#how", label: t("class.site.how") },
          { href: "/#faq", label: t("nav.faq") },
          { href: "/about", label: t("nav.about") },
        ]
      : [
          { href: courseHref, label: t("nav.course") },
          { href: "/#method", label: t("nav.method") },
          { href: "/#faq", label: t("nav.faq") },
          { href: "/about", label: t("nav.about") },
          { href: "/live", label: t("nav.live") },
        ]
  ).map((item, i) => ({ ...item, num: num.format(i + 1) }));
  const menuItem = "flex min-h-11 w-full items-center gap-3 px-3 text-left text-[15px] text-white/85 transition-colors hover:bg-white/10 hover:text-white";
  const initial = user ? (user.name.trim().charAt(0) || "?").toUpperCase() : "";

  const langForm = (big: boolean) => (
    <form action={setLanguageAction.bind(null, otherLang)}>
      <button type="submit" lang={otherLang} className={`inline-flex cursor-pointer items-center gap-2 px-3 font-medium text-white/85 ${big ? "h-12 text-lg" : "h-10 text-[15px]"} transition-colors hover:text-white`}>
        <Icon name="globe" className="h-4 w-4" />
        {t("lang.switch")}
      </button>
    </form>
  );

  return (
    <HeaderShell>
      <div className="flex items-center gap-2 px-page py-2.5 sm:gap-3">
        <Link href="/" className="flex min-w-0 shrink items-center gap-2 sm:gap-3 dt:flex-1">
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center bg-[rgb(114,114,114)] font-[family-name:var(--font-display)] text-xl leading-none text-white">
            \
          </span>
          <span className="truncate text-base font-medium tracking-[-0.01em] max-[340px]:hidden sm:text-xl">{brand}</span>
        </Link>

        <MenuPanel items={nav} menuLabel={t("nav.menu")} closeLabel={t("nav.menuClose")}>
          <div className="flex flex-wrap items-center gap-2 px-page py-4 tb:p-2">
            {langForm(true)}
            {user ? null : (
              <Link href="/login" className="btn-ghost tb:hidden">
                <Icon name="user" className="h-4 w-4" />
                {t("nav.student")}
              </Link>
            )}
          </div>
        </MenuPanel>

        <div className="ml-auto flex items-center gap-2 dt:ml-0 dt:flex-1 dt:justify-end">
          <div className="hidden dt:block">{langForm(false)}</div>
          {user ? (
            <details className="group relative">
              <summary aria-label={t("nav.account")} className="flex h-10 cursor-pointer items-center gap-2 pl-1 pr-2">
                <span className="flex h-8 w-8 items-center justify-center bg-white text-sm font-semibold text-brand-600">{initial}</span>
                <Icon name="chevronDown" className="chevron h-4 w-4 text-white/70 transition-transform" />
              </summary>
              <div className="absolute right-0 z-50 mt-2 w-64 bg-ink p-1.5 shadow-lift ring-1 ring-white/15">
                <div className="border-b border-white/10 px-3 pb-2 pt-1.5">
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  <p className="truncate text-xs text-white/60">{user.email}</p>
                </div>
                <div className="pt-1.5">
                  <Link href={live ? "/portal" : "/dashboard"} className={menuItem}>
                    <Icon name="dashboard" className="h-4 w-4" />
                    {t(live ? "class.nav.label" : "nav.myLearning")}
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
              <Link href={live ? "/admission" : "/register"} className="btn-light px-3! text-sm! sm:px-5! sm:text-base!">
                {t(live ? "class.cta.admit" : "nav.register")}
              </Link>
            </>
          )}
        </div>
      </div>
    </HeaderShell>
  );
}
