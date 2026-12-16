import Link from "next/link";
import { getLang, getT } from "@/lib/i18n";
import { LogoMark } from "@/components/ui/Logo";

export async function SiteFooter() {
  const t = getT(await getLang());
  const col = "space-y-2.5 text-sm";
  const link = "text-slate-300 hover:text-white";
  const head = "mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400";
  return (
    <footer className="no-print mt-16 bg-slate-950 text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Link href="/" className="inline-flex items-center gap-2.5 text-lg font-bold text-white">
            <LogoMark className="h-9 w-9" />
            {t("brand.name")}
          </Link>
          <p className="max-w-xs text-sm text-slate-400">{t("footer.tagline")}</p>
        </div>
        <nav aria-label={t("footer.explore")}>
          <h2 className={head}>{t("footer.explore")}</h2>
          <ul className={col}>
            <li><Link className={link} href="/courses">{t("nav.courses")}</Link></li>
            <li><Link className={link} href="/live">{t("nav.live")}</Link></li>
            <li><Link className={link} href="/dashboard">{t("nav.dashboard")}</Link></li>
            <li><Link className={link} href="/verify">{t("verify.title")}</Link></li>
          </ul>
        </nav>
        <nav aria-label={t("footer.company")}>
          <h2 className={head}>{t("footer.company")}</h2>
          <ul className={col}>
            <li><Link className={link} href="/about">{t("nav.about")}</Link></li>
            <li><Link className={link} href="/faq">{t("nav.faq")}</Link></li>
          </ul>
        </nav>
        <nav aria-label={t("footer.legal")}>
          <h2 className={head}>{t("footer.legal")}</h2>
          <ul className={col}>
            <li><Link className={link} href="/terms">{t("nav.terms")}</Link></li>
            <li><Link className={link} href="/privacy">{t("nav.privacy")}</Link></li>
            <li><Link className={link} href="/refund">{t("nav.refund")}</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} {t("brand.name")}. {t("footer.rights")}
      </div>
    </footer>
  );
}
