import type { Metadata } from "next";
import { Faq, FAQ_COUNT } from "@/components/Faq";
import { getLang, getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("faq.title") };
}

export default async function FaqPage() {
  const t = getT(await getLang());
  return (
    <main>
      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-brand-900 text-white">
        <div className="mx-auto max-w-3xl px-3.5 py-12 sm:px-6">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("faq.title")}</h1>
          <p className="mt-3 text-brand-100">{t("faq.intro")}</p>
        </div>
      </section>
      <div className="mx-auto max-w-3xl px-3.5 py-10 sm:px-6">
        <Faq t={t} limit={FAQ_COUNT} />
      </div>
    </main>
  );
}
