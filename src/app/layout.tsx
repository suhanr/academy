import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Academy",
  description: "Online courses with live trainer sessions",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <body className="min-h-screen bg-white text-slate-900 antialiased">{children}</body>
    </html>
  );
}
