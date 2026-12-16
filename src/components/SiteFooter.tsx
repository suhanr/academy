import Link from "next/link";
import { getLang, getT } from "@/lib/i18n";
import { getFeaturedSlug } from "@/server/home/featured";

export async function SiteFooter() {
  const t = getT(await getLang());
  const featured = await getFeaturedSlug();
  const link = "text-slate-300 transition-colors hover:text-white";
  const head = "mono mb-4 text-slate-500";
  return (
    <footer className="no-print stage overflow-hidden text-slate-300">
      <div className="mx-auto grid max-w-[90rem] gap-10 px-4 pt-16 sm:px-6 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <p className="max-w-sm text-lg leading-relaxed text-white">{t("footer.tagline")}</p>
        <nav aria-label={t("footer.explore")}>
          <h2 className={head}>{t("footer.explore")}</h2>
          <ul className="space-y-2 text-sm">
            <li><Link className={link} href={featured ? `/courses/${featured}` : "/courses"}>{t("nav.course")}</Link></li>
            <li><Link className={link} href="/dashboard">{t("nav.dashboard")}</Link></li>
            <li><Link className={link} href="/live">{t("nav.live")}</Link></li>
            <li><Link className={link} href="/verify">{t("verify.title")}</Link></li>
          </ul>
        </nav>
        <nav aria-label={t("footer.company")}>
          <h2 className={head}>{t("footer.company")}</h2>
          <ul className="space-y-2 text-sm">
            <li><Link className={link} href="/about">{t("nav.about")}</Link></li>
            <li><Link className={link} href="/faq">{t("nav.faq")}</Link></li>
          </ul>
        </nav>
        <nav aria-label={t("footer.legal")}>
          <h2 className={head}>{t("footer.legal")}</h2>
          <ul className="space-y-2 text-sm">
            <li><Link className={link} href="/terms">{t("nav.terms")}</Link></li>
            <li><Link className={link} href="/privacy">{t("nav.privacy")}</Link></li>
            <li><Link className={link} href="/refund">{t("nav.refund")}</Link></li>
          </ul>
        </nav>
      </div>
      <p aria-hidden="true" className="mt-14 select-none overflow-hidden whitespace-nowrap px-3 font-[family-name:var(--font-display)] text-[14.5vw] uppercase leading-[0.8] tracking-[-0.045em] text-white/[0.07] sm:px-5">
        {t("brand.name")}
      </p>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[90rem] flex-wrap justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:px-6">
          <p>
            © {new Date().getFullYear()} {t("brand.name")}. {t("footer.rights")}
          </p>
          <p>{t("footer.fontCredit")}</p>
        </div>
      </div>
    </footer>
  );
}
