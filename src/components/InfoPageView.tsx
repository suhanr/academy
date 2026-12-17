import type { InfoPage } from "@/content/pages";

/** Readable prose layout for the information pages. */
export function InfoPageView({ page }: { page: InfoPage }) {
  return (
    <main>
      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-brand-900 text-white">
        <div className="mx-auto max-w-3xl px-3.5 py-12 sm:px-6">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{page.title}</h1>
          <p className="mt-3 text-brand-100">{page.intro}</p>
        </div>
      </section>
      <div className="mx-auto max-w-3xl space-y-8 px-3.5 py-10 sm:px-6">
        {page.sections.map((s) => (
          <section key={s.heading} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="text-xl font-bold">{s.heading}</h2>
            <div className="mt-3 space-y-3 text-slate-800">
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
