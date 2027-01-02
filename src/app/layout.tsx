import type { Metadata, Viewport } from "next";
import { FooterSwitch } from "@/components/FooterSwitch";
import { SiteFooter, SlimFooter } from "@/components/SiteFooter";
import { ScrollToTop } from "@/components/ScrollToTop";
import { SiteHeader } from "@/components/SiteHeader";
import { env } from "@/lib/env";
import { getLang, getT } from "@/lib/i18n";
import { getBrand, getSite } from "@/server/site/mode";
import "./globals.css";

/** What a page without a description or share picture of its own falls back to. */
export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const [name, site] = await Promise.all([getBrand(lang), getSite()]);
  return {
    metadataBase: new URL(env.APP_URL),
    title: { default: name, template: `%s · ${name}` },
    description: getT(lang)(site === "live" ? "class.site.tagline" : "footer.tagline"),
  };
}

export const viewport: Viewport = { themeColor: "#010916" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const t = getT(lang);
  const site = await getSite();
  return (
    <html data-scroll-behavior="smooth" data-site={site} lang={lang}>
      <body className="flex min-h-dvh flex-col bg-slate-50 font-sans text-slate-900 antialiased">
        <a
          href="#main"
          className="no-print sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-medium focus:text-brand-700 focus:shadow-lg"
        >
          {t("nav.skip")}
        </a>
        <SiteHeader />
        <div id="main" className="flex-1">
          {children}
        </div>
        <FooterSwitch full={<SiteFooter />} slim={<SlimFooter />} />
        {site === "live" ? null : <ScrollToTop label={t("nav.top")} />}
      </body>
    </html>
  );
}
