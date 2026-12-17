import type { InfoPage } from "@/content/pages";
import { getLang } from "@/lib/i18n";

/** Readable prose layout for the information pages: plain text under headings, no boxes. */
export async function InfoPageView({ page }: { page: InfoPage }) {
  const index = new Intl.NumberFormat((await getLang()) === "bn" ? "bn-BD" : "en-US", { minimumIntegerDigits: 2, useGrouping: false });
  return (
    <main>
      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-brand-900 text-white">
        <div className="mx-auto max-w-3xl px-3.5 py-12 sm:px-6">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{page.title}</h1>
          <p className="mt-3 text-brand-100">{page.intro}</p>
        </div>
      </section>
      <div className="mx-auto max-w-3xl px-3.5 py-12 sm:px-6 sm:py-16">
        {page.sections.map((s, i) => (
          <section key={s.heading} className={i === 0 ? "" : "mt-12 border-t border-slate-300/70 pt-10 sm:mt-14 sm:pt-12"}>
            <p aria-hidden="true" className="text-sm font-semibold tabular-nums tracking-wide text-brand-600">
              {index.format(i + 1)}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{s.heading}</h2>
            <div className="mt-5 space-y-5 text-[17px] leading-8 text-slate-700">
              {s.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
