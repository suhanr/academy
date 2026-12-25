import Link from "next/link";
import { PageHead } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/content/pages";
import { getLang, getT } from "@/lib/i18n";
import { pageMeta, SITE_NAME } from "@/lib/page-meta";

export async function infoPageMeta(key: PageKey) {
  const lang = await getLang();
  const { title, intro } = PAGES[key][lang];
  return pageMeta({ title, description: intro, path: `/${key}`, lang, absoluteTitle: title.includes(SITE_NAME) });
}

/** The information pages: a list of the parts, then plain text under numbered headings. */
export async function InfoPageView({ page: key }: { page: PageKey }) {
  const lang = await getLang();
  const t = getT(lang);
  const page = PAGES[key][lang];
  const number = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", { minimumIntegerDigits: 2, useGrouping: false });
  const parts = page.sections.map((s, i) => ({ ...s, id: `part-${i + 1}`, num: number.format(i + 1) }));
  return (
    <main className="bg-paper text-slate-950">
      <PageHead crumb={t("public.info.label")} title={page.title} lead={page.intro} />
      <div className="grid px-page pb-24 pt-10 dt:grid-cols-[4fr_8fr] dt:gap-14 dt:pt-16">
        <nav aria-label={t("public.info.parts")} className="hidden self-start dt:sticky dt:top-28 dt:block">
          <ul className="border-b border-slate-950/16">
            {parts.map((p) => (
              <li key={p.id} className="border-t border-slate-950/16">
                <a href={`#${p.id}`} className="flex min-h-12 items-center gap-4 py-2 text-[17px] font-medium transition-colors hover:text-brand-600">
                  <span aria-hidden="true" className="label w-7 shrink-0 text-[#3f4654]">
                    {p.num}
                  </span>
                  {p.heading}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          {parts.map((p) => (
            <section key={p.id} id={p.id} aria-labelledby={`${p.id}-title`} className="scroll-mt-24 border-t border-slate-950/16 pb-12 pt-6 tb:pb-16">
              <p aria-hidden="true" className="label text-brand-600">
                {p.num}
              </p>
              <h2 id={`${p.id}-title`} className="mt-3 text-[28px] font-medium leading-snug tb:text-[36px]">
                {p.heading}
              </h2>
              <div className="mt-5 max-w-2xl space-y-5 text-[17px] leading-[1.75] text-[#303a49] tb:text-[18px]">
                {p.paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </div>
            </section>
          ))}
          {key === "about" ? (
            <Link href="/courses" className="flex min-h-[60px] w-full items-center justify-between gap-4 bg-ink px-6 text-lg font-medium text-white transition-colors hover:bg-brand-600 tb:w-[400px]">
              {t("public.faq.look")}
              <Icon name="arrowRight" className="h-5 w-5" />
            </Link>
          ) : null}
        </div>
      </div>
    </main>
  );
}
