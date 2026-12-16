import Link from "next/link";
import { getLang, getT } from "@/lib/i18n";
import { logoutAction, setLanguageAction } from "@/server/auth/actions";
import { getCurrentUser } from "@/server/auth/guards";

export async function SiteHeader() {
  const lang = await getLang();
  const t = getT(lang);
  const user = await getCurrentUser();
  const otherLang = lang === "bn" ? "en" : "bn";
  const linkClass = "rounded-lg px-2.5 py-1.5 font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700";
  const buttonClass = "rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 p-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold text-indigo-700">
          <span aria-hidden="true" className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm text-white">A</span>
          {t("brand.name")}
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-1 text-sm">
          <Link href="/courses" className={linkClass}>
            {t("nav.courses")}
          </Link>
          {user ? (
            <Link href="/dashboard" className={linkClass}>
              {t("nav.dashboard")}
            </Link>
          ) : null}
          {user ? (
            <Link href="/live" className={linkClass}>
              {t("nav.live")}
            </Link>
          ) : null}
          {user?.role === "ADMIN" ? (
            <Link href="/admin" className={linkClass}>
              {t("nav.admin")}
            </Link>
          ) : null}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-1 text-sm">
          <form action={setLanguageAction.bind(null, otherLang)}>
            <button type="submit" lang={otherLang} className={buttonClass}>
              {t("lang.switch")}
            </button>
          </form>
          {user ? (
            <>
              <span className="px-2 font-medium">{user.name}</span>
              <form action={logoutAction}>
                <button type="submit" className={buttonClass}>
                  {t("nav.logout")}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={linkClass}>
                {t("nav.login")}
              </Link>
              <Link href="/register" className="rounded-lg bg-indigo-600 px-3.5 py-1.5 font-medium text-white hover:bg-indigo-700">
                {t("nav.register")}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
