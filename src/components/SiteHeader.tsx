import Link from "next/link";
import { getLang, getT } from "@/lib/i18n";
import { logoutAction, setLanguageAction } from "@/server/auth/actions";
import { getCurrentUser } from "@/server/auth/guards";

export async function SiteHeader() {
  const lang = await getLang();
  const t = getT(lang);
  const user = await getCurrentUser();
  const otherLang = lang === "bn" ? "en" : "bn";
  const linkClass = "rounded px-2 py-1 hover:bg-slate-100";
  const buttonClass = "rounded px-2 py-1 hover:bg-slate-100";

  return (
    <header className="border-b border-slate-200">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 p-3">
        <Link href="/" className="text-lg font-bold">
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
              <Link href="/register" className="rounded bg-slate-900 px-3 py-1 text-white hover:bg-slate-700">
                {t("nav.register")}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
