import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { getLang, getT } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Academy",
  description: "Online courses with live trainer sessions",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body className="flex min-h-screen flex-col bg-slate-50 font-sans text-slate-900 antialiased">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <footer className="border-t border-slate-200 bg-white py-6 text-center text-sm text-slate-600">
          © {new Date().getFullYear()} {getT(lang)("brand.name")}
        </footer>
      </body>
    </html>
  );
}
