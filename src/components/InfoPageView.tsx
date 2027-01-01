import Link from "next/link";
import { ContactLines } from "@/components/ContactLines";
import { PageHead } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { LIVE_PAGES } from "@/content/live-pages";
import { PAGES, type PageKey } from "@/content/pages";
import { getLang, getT } from "@/lib/i18n";
import { sitePageMeta } from "@/lib/site-meta";
import { getContact } from "@/server/settings/contact";
import { getBrand, getSite } from "@/server/site/mode";

export async function infoPageMeta(key: PageKey) {
  const lang = await getLang();
  const { title, intro } = ((await getSite()) === "live" ? LIVE_PAGES : PAGES)[key][lang];
  return sitePageMeta({ title, description: intro, path: `/${key}`, absoluteTitle: title.includes(await getBrand(lang)) });
}

/** The information pages: a list of the parts, then plain text under numbered headings. */
export async function InfoPageView({ page: key }: { page: PageKey }) {
  const lang = await getLang();
  const t = getT(lang);
  const live = (await getSite()) === "live";
  const page = (live ? LIVE_PAGES : PAGES)[key][lang];
  const contact = await getContact();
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
          {contact.phone || contact.email ? (
            <section aria-labelledby="contact-title" className="mb-12 bg-white p-6 text-[17px] tb:p-8">
              <h2 id="contact-title" className="mb-2 text-[22px] font-medium">{t("public.contact.title")}</h2>
              <ContactLines contact={contact} t={t} />
            </section>
          ) : null}
          {key === "about" ? (
            <Link href={live ? "/admission" : "/courses"} className="flex min-h-[60px] w-full items-center justify-between gap-4 bg-ink px-6 text-lg font-medium text-white transition-colors hover:bg-brand-600 tb:w-[400px]">
              {t(live ? "class.cta.admit" : "public.faq.look")}
              <Icon name="arrowRight" className="h-5 w-5" />
            </Link>
          ) : null}
        </div>
      </div>
    </main>
  );
}
