import Link from "next/link";
import { HeroMotion } from "@/components/art/HeroMotion";
import { Head } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { getSite } from "@/server/site/mode";

export default async function NotFound() {
  const lang = await getLang();
  const t = getT(lang);
  const live = (await getSite()) === "live";
  return (
    <main className="relative overflow-hidden bg-ink px-page pb-24 pt-8 text-white">
      <div aria-hidden="true" className="absolute inset-0 opacity-70 [mask-image:linear-gradient(#000_40%,transparent)]">
        <HeroMotion />
      </div>
      <div className="page-head relative">
        <Head index={formatNumber(404, lang)} title={t("public.notFound.label")} />
        <h1 className="jost mt-16 max-w-5xl text-[min(44px,12vw)] font-medium! leading-[1.14]! tb:mt-24 tb:text-[80px] dt:text-[104px]">{t("notFound.title")}</h1>
        <p className="mt-6 max-w-xl text-[18px] leading-[1.6] text-white/85 tb:text-[19px]">{t("notFound.body")}</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/" className="btn-light h-[54px]">
            {t("notFound.home")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
          <Link href={live ? "/admission" : "/courses"} className="btn-ghost h-[54px]">
            {t(live ? "class.cta.admit" : "nav.courses")}
          </Link>
        </div>
      </div>
    </main>
  );
}
