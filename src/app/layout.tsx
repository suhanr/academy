import type { Metadata, Viewport } from "next";
import { FooterSwitch } from "@/components/FooterSwitch";
import { SiteFooter, SlimFooter } from "@/components/SiteFooter";
import { ScrollToTop } from "@/components/ScrollToTop";
import { SiteHeader } from "@/components/SiteHeader";
import { getLang, getT } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Shikhi.AI", template: "%s · Shikhi.AI" },
  description: "Online courses with live trainer sessions",
};

export const viewport: Viewport = { themeColor: "#010916" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const t = getT(lang);
  return (
    <html data-scroll-behavior="smooth" lang={lang}>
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
        <ScrollToTop label={t("nav.top")} />
      </body>
    </html>
  );
}
