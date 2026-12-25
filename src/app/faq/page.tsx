import type { Metadata } from "next";
import Link from "next/link";
import { Faq, FAQ_COUNT } from "@/components/Faq";
import { PageHead } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";
import { pageMeta } from "@/lib/page-meta";
import { getFeaturedSlug } from "@/server/home/featured";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = getT(lang);
  return pageMeta({ title: t("faq.title"), description: t("faq.intro"), path: "/faq", lang });
}

export default async function FaqPage() {
  const t = getT(await getLang());
  const featured = await getFeaturedSlug();
  return (
    <main className="bg-paper text-slate-950">
      <PageHead crumb={t("public.info.label")} title={t("faq.title")} lead={t("faq.intro")} />
      <div className="grid gap-14 px-page pb-24 pt-10 dt:grid-cols-[8fr_4fr] dt:pt-16">
        <Faq t={t} limit={FAQ_COUNT} />
        <section aria-labelledby="still-title" className="self-start bg-brand-600 p-7 text-white dt:sticky dt:top-28">
          <h2 id="still-title" className="text-[26px] font-medium leading-snug">
            {t("public.faq.stillTitle")}
          </h2>
          <p className="mt-4 text-[17px] leading-[1.6] text-white/90">{t("public.faq.stillBody")}</p>
          <Link href={featured ? `/courses/${encodeURIComponent(featured)}` : "/courses"} className="mt-7 flex min-h-[56px] items-center justify-between gap-4 bg-white px-5 text-[17px] font-medium text-brand-600 transition-colors hover:bg-slate-50">
            {t("public.faq.look")}
            <Icon name="arrowRight" className="h-5 w-5" />
          </Link>
        </section>
      </div>
    </main>
  );
}
