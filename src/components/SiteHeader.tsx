import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { getLang, getT } from "@/lib/i18n";
import { logoutAction, setLanguageAction } from "@/server/auth/actions";
import { getCurrentUser } from "@/server/auth/guards";

function SearchForm({ placeholder, label, submit, className = "" }: { placeholder: string; label: string; submit: string; className?: string }) {
  return (
    <form action="/courses" method="get" role="search" className={`relative ${className}`}>
      <label htmlFor="site-search" className="sr-only">
        {label}
      </label>
      <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      <input
        id="site-search"
        name="q"
        type="search"
        maxLength={100}
        placeholder={placeholder}
        className="h-10 w-full rounded-full border border-slate-300 bg-slate-50 pl-10 pr-4 text-sm placeholder:text-slate-500 hover:border-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
      />
      <button type="submit" className="sr-only">
        {submit}
      </button>
    </form>
  );
}

export async function SiteHeader() {
  const lang = await getLang();
  const t = getT(lang);
  const user = await getCurrentUser();
  const otherLang = lang === "bn" ? "en" : "bn";
  const linkClass =
    "inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-indigo-700";
  const menuItem =
    "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 hover:text-indigo-700";
  const initial = user ? (user.name.trim().charAt(0) || "?").toUpperCase() : "";

  const langForm = (
    <form action={setLanguageAction.bind(null, otherLang)}>
      <button
        type="submit"
        lang={otherLang}
        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
      >
        <Icon name="globe" className="h-4 w-4" />
        {t("lang.switch")}
      </button>
    </form>
  );

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900">
          <LogoMark className="h-9 w-9" />
          <span>{t("brand.name")}</span>
        </Link>

        <nav aria-label="Main" className="ml-3 hidden items-center gap-1 lg:flex">
          <Link href="/courses" className={linkClass}>
            {t("nav.courses")}
          </Link>
          {user ? (
            <Link href="/live" className={linkClass}>
              {t("nav.live")}
            </Link>
          ) : null}
          <Link href="/about" className={linkClass}>
            {t("nav.about")}
          </Link>
        </nav>

        <SearchForm
          placeholder={t("search.placeholder")}
          label={t("search.label")}
          submit={t("search.submit")}
          className="mx-auto hidden max-w-md flex-1 md:block"
        />

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <div className="hidden sm:block">{langForm}</div>
          {user ? (
            <details className="group relative">
              <summary
                aria-label={t("nav.account")}
                className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition-colors hover:bg-slate-100"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">{initial}</span>
                <Icon name="chevronDown" className="chevron h-4 w-4 text-slate-500 transition-transform" />
              </summary>
              <div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lift">
                <div className="border-b border-slate-100 px-3 pb-2 pt-1">
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  <p className="truncate text-xs text-slate-600">{user.email}</p>
                </div>
                <div className="pt-2">
                  <Link href="/dashboard" className={menuItem}>
                    <Icon name="dashboard" className="h-4 w-4" />
                    {t("nav.myLearning")}
                  </Link>
                  <Link href="/live" className={menuItem}>
                    <Icon name="calendar" className="h-4 w-4" />
                    {t("nav.live")}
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
              <Link href="/login" className={`${linkClass} hidden sm:inline-flex`}>
                {t("nav.login")}
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
              >
                {t("nav.register")}
              </Link>
            </>
          )}

          <details className="group relative lg:hidden">
            <summary aria-label={t("nav.menu")} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-slate-100">
              <Icon name="menu" className="h-5 w-5 group-open:hidden" />
              <Icon name="close" className="hidden h-5 w-5 group-open:block" />
            </summary>
            <div className="fixed inset-x-0 top-16 max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-slate-200 bg-white p-4 shadow-lift">
              <SearchForm placeholder={t("search.placeholder")} label={t("search.label")} submit={t("search.submit")} className="mb-3 md:hidden" />
              <nav aria-label="Mobile" className="space-y-1">
                <Link href="/courses" className={menuItem}>
                  <Icon name="book" className="h-4 w-4" />
                  {t("nav.courses")}
                </Link>
                {user ? (
                  <Link href="/live" className={menuItem}>
                    <Icon name="calendar" className="h-4 w-4" />
                    {t("nav.live")}
                  </Link>
                ) : (
                  <Link href="/login" className={menuItem}>
                    <Icon name="user" className="h-4 w-4" />
                    {t("nav.login")}
                  </Link>
                )}
                <Link href="/about" className={menuItem}>
                  <Icon name="help" className="h-4 w-4" />
                  {t("nav.about")}
                </Link>
                <div className="sm:hidden">{langForm}</div>
              </nav>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
