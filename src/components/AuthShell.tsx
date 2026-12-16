import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { getLang, getT } from "@/lib/i18n";

/** Two-column frame for the sign-in pages: brand panel on the left (hidden on phones), form card on the right. */
export async function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const t = getT(await getLang());
  const points = [t("auth.side.p1"), t("auth.side.p2"), t("auth.side.p3")];
  return (
    <main className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 p-12 text-white lg:flex lg:flex-col lg:items-end lg:justify-center">
        <div aria-hidden="true" className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10" />
        <div aria-hidden="true" className="absolute -bottom-20 -left-10 h-72 w-72 rounded-full bg-white/10" />
        <div className="relative w-full max-w-md">
          <LogoMark className="h-12 w-12" />
          <h2 className="mt-6 text-3xl font-extrabold tracking-tight">{t("auth.side.title")}</h2>
          <p className="mt-3 max-w-sm text-indigo-100">{t("footer.tagline")}</p>
          <ul className="mt-8 space-y-4">
            {points.map((p) => (
              <li key={p} className="flex items-center gap-3 font-medium">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15">
                  <Icon name="check" className="h-4 w-4" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {children}
        </div>
      </section>
    </main>
  );
}
