import Link from "next/link";
import { FitText } from "@/components/home/FitText";
import { getLang, getT } from "@/lib/i18n";
import { getFeaturedSlug } from "@/server/home/featured";
import { getContact } from "@/server/settings/contact";

export async function SiteFooter() {
  const t = getT(await getLang());
  const [featured, contact] = await Promise.all([getFeaturedSlug(), getContact()]);
  const head = "label mb-5 text-white/60";
  const list = "space-y-2.5 text-[15px]";
  return (
    <footer className="no-print overflow-hidden bg-ink px-page pb-5 pt-24 text-white">
      <div className="grid gap-12 tb:grid-cols-2 dt:grid-cols-4">
        <div>
          <h2 className={head}>{t("brand.name")}</h2>
          <p className="max-w-xs text-[15px] leading-relaxed text-white/80">{t("footer.tagline")}</p>
        </div>
        <nav aria-label={t("footer.explore")}>
          <h2 className={head}>{t("footer.explore")}</h2>
          <ul className={list}>
            <li><Link className="f-link" href={featured ? `/courses/${featured}` : "/courses"}>{t("nav.course")}</Link></li>
            <li><Link className="f-link" href="/dashboard">{t("nav.dashboard")}</Link></li>
            <li><Link className="f-link" href="/live">{t("nav.live")}</Link></li>
            <li><Link className="f-link" href="/verify">{t("verify.title")}</Link></li>
          </ul>
        </nav>
        <nav aria-label={t("footer.company")}>
          <h2 className={head}>{t("footer.company")}</h2>
          <ul className={list}>
            <li><Link className="f-link" href="/about">{t("nav.about")}</Link></li>
            <li><Link className="f-link" href="/faq">{t("nav.faq")}</Link></li>
            {contact.phone ? <li><a className="f-link" href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}>{contact.phone}</a></li> : null}
            {contact.email ? <li><a className="f-link break-all" href={`mailto:${contact.email}`}>{contact.email}</a></li> : null}
          </ul>
        </nav>
        <nav aria-label={t("footer.legal")}>
          <h2 className={head}>{t("footer.legal")}</h2>
          <ul className={list}>
            <li><Link className="f-link" href="/terms">{t("nav.terms")}</Link></li>
            <li><Link className="f-link" href="/privacy">{t("nav.privacy")}</Link></li>
            <li><Link className="f-link" href="/refund">{t("nav.refund")}</Link></li>
          </ul>
        </nav>
      </div>
      <div className="rise-up pb-7 pt-[120px]">
        <FitText text={t("brand.name")} className="jost leading-[0.8] tracking-[-0.02em] text-white" />
      </div>
      <div className="label flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-white/16 pt-4 text-white/70">
        <p>
          © {new Date().getFullYear()} {t("brand.name")}. {t("footer.rights")}
        </p>
        <p className="normal-case">{t("footer.fontCredit")}</p>
        <a href="#main" className="f-link">
          [ {t("footer.top")} ]
        </a>
      </div>
    </footer>
  );
}

/** One quiet line under the portals and the classroom, in place of the big public footer. */
export async function SlimFooter() {
  const t = getT(await getLang());
  return (
    <footer className="no-print border-t border-slate-200 bg-paper px-page py-4 text-slate-600">
      <div className="label flex flex-wrap justify-between gap-3">
        <span>
          © {new Date().getFullYear()} {t("brand.name")}
        </span>
        <Link href="/faq" className="hover:text-brand-600">{t("public.slimHelp")}</Link>
      </div>
    </footer>
  );
}
