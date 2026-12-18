import type { Metadata, Viewport } from "next";
import { SiteDock } from "@/components/SiteDock";
import { SiteFooter } from "@/components/SiteFooter";
import { RevealRoot } from "@/components/fx/RevealRoot";
import { SiteHeader } from "@/components/SiteHeader";
import { getLang, getT } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Academy", template: "%s · Academy" },
  description: "Online courses with live trainer sessions",
};

export const viewport: Viewport = { themeColor: "#010916" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const t = getT(lang);
  return (
    <html lang={lang}>
      <body className="flex min-h-dvh flex-col bg-slate-50 font-sans text-slate-900 antialiased">
        <a
          href="#main"
          className="no-print sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-medium focus:text-brand-700 focus:shadow-lg"
        >
          {t("nav.skip")}
        </a>
        <div aria-hidden="true" className="scroll-progress no-print pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-brand-500" />
        <SiteHeader />
        <SiteDock />
        <RevealRoot />
        <div id="main" className="flex-1">
          {children}
        </div>
        <SiteFooter />
      </body>
    </html>
  );
}
