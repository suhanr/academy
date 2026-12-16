import { Icon } from "@/components/ui/Icon";
import type { MessageKey } from "@/lib/i18n";

const ITEMS = [1, 2, 3, 4, 5, 6] as const;

export function Faq({ t, limit = ITEMS.length }: { t: (key: MessageKey) => string; limit?: number }) {
  return (
    <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-card">
      {ITEMS.slice(0, limit).map((n) => (
        <details key={n} className="group px-5 py-1">
          <summary className="flex min-h-14 items-center justify-between gap-4 py-3 font-semibold text-slate-900 hover:text-indigo-700">
            {t(`faq.q${n}` as MessageKey)}
            <Icon name="chevronDown" className="chevron h-5 w-5 text-slate-500 transition-transform" />
          </summary>
          <p className="pb-4 pr-8 text-slate-700">{t(`faq.a${n}` as MessageKey)}</p>
        </details>
      ))}
    </div>
  );
}
