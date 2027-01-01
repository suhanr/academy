import { Icon } from "@/components/ui/Icon";
import type { MessageKey } from "@/lib/i18n";

/**
 * Questions to tap, one open at a time. On a phone the answer opens under its question; on a wide
 * screen the open answer fills the panel beside the list. Plain <details>, so it needs no script.
 */
export function FaqBoard({ t, count }: { t: (key: MessageKey) => string; count: number }) {
  return (
    <div className="relative mt-8 dt:min-h-[500px] dt:pr-[calc(58.333%+8px)]">
      <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-[58.333%] items-center justify-center bg-brand-600 dt:flex"><span className="jost text-[320px] leading-none! text-white/20">?</span></div>
      <div className="space-y-2">
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
          <details key={n} name="home-faq" open={n === 1} className="group">
            <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 bg-white px-5 py-3.5 text-[19px] font-medium leading-snug text-slate-950 transition-colors group-open:bg-brand-600 [details:not([open])>&]:hover:bg-brand-50 group-open:text-white [&::-webkit-details-marker]:hidden">
              {t(`class.faq.q${n}` as MessageKey)}
              <Icon name="plus" className="h-5 w-5 shrink-0 transition-transform duration-300 group-open:rotate-45 dt:hidden" />
              <Icon name="arrowRight" className="hidden h-5 w-5 shrink-0 dt:block" />
            </summary>
            <div className="bg-brand-600 px-5 pb-6 text-white dt:absolute dt:inset-y-0 dt:right-0 dt:flex dt:w-[58.333%] dt:flex-col dt:justify-center dt:p-14">
              <p aria-hidden="true" className="jost mb-5 hidden text-[48px] leading-[1.2]! dt:block">{t(`class.faq.q${n}` as MessageKey)}</p>
              <p className="job-rise text-[18px] leading-[1.6] dt:text-[22px]">{t(`class.faq.a${n}` as MessageKey)}</p>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
