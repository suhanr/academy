import type { MessageKey } from "@/lib/i18n";

const ITEMS = [1, 2, 3, 4, 5, 6] as const;

/** Question rows: a small index on the left, the question in display type, a round plus that turns into a cross. */
export function Faq({ t, limit = ITEMS.length, dark = false }: { t: (key: MessageKey) => string; limit?: number; dark?: boolean }) {
  const rule = dark ? "border-white/15" : "border-slate-300";
  return (
    <div className={`border-t ${rule}`}>
      {ITEMS.slice(0, limit).map((n) => (
        <details key={n} className={`group border-b ${rule}`}>
          <summary className="grid grid-cols-[3rem_1fr_auto] items-start gap-4 py-6 sm:grid-cols-[8rem_1fr_auto]">
            <span className={`mono pt-1.5 ${dark ? "text-slate-500" : "text-slate-500"}`}>{String(n).padStart(3, "0")}</span>
            <span className={`display text-xl sm:text-2xl ${dark ? "text-white" : "text-slate-950"} transition-colors group-hover:text-brand-600`}>{t(`faq.q${n}` as MessageKey)}</span>
            <span aria-hidden="true" className="plus flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white transition-transform duration-300">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </summary>
          <p className={`-mt-2 pb-7 pl-[4rem] pr-12 sm:pl-[9rem] ${dark ? "text-slate-300" : "text-slate-700"} max-w-3xl`}>{t(`faq.a${n}` as MessageKey)}</p>
        </details>
      ))}
    </div>
  );
}
