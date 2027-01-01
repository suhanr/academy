import type { MessageKey } from "@/lib/i18n";

/** public.faq.q1.. in this order; the home and course pages show the first six. */
export const FAQ_COUNT = 9;
/** class.faq.q1.. of the live site. */
export const LIVE_FAQ_COUNT = 10;

/** Question rows on hairlines: the question in medium sans, a square plus that turns into a cross. */
export function Faq({ t, limit = 6, dark = false, area = "public" }: { t: (key: MessageKey) => string; limit?: number; dark?: boolean; area?: "public" | "class" }) {
  const rule = dark ? "border-white/15" : "border-[rgb(1_9_22/0.16)]";
  return (
    <div className={`border-b ${rule}`}>
      {Array.from({ length: limit }, (_, i) => i + 1).map((n) => (
        <details key={n} className={`group border-t ${rule}`}>
          <summary className="flex cursor-pointer items-start justify-between gap-6 py-[22px]">
            <span className={`text-lg font-medium leading-snug sm:text-[22px] ${dark ? "text-white" : "text-slate-950"}`}>{t(`${area}.faq.q${n}` as MessageKey)}</span>
            <span
              aria-hidden="true"
              className={`plus flex h-8 w-8 shrink-0 items-center justify-center transition-[transform,background-color] duration-300 ${dark ? "bg-white/15 text-white" : "bg-ink text-white group-hover:bg-brand-600"}`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </summary>
          <p className={`max-w-2xl pb-7 pr-12 text-[17px] leading-[1.55] ${dark ? "text-slate-300" : "text-[#3f4654]"}`}>{t(`${area}.faq.a${n}` as MessageKey)}</p>
        </details>
      ))}
    </div>
  );
}
