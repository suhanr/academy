import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export type PlanProps = { label: string; badge?: string; big: string; bigSmall?: boolean; items: string[]; href: string; cta: string; highlight?: boolean };

/** One column of the price section. */
export function Plan({ label, badge, big, bigSmall = false, items, href, cta, highlight = false }: PlanProps) {
  const rule = highlight ? "border-white/40" : "border-[rgb(1_9_22/0.14)]";
  return (
    <div className={`flex flex-col gap-7 p-7 ${highlight ? "bg-brand-600 text-white" : "bg-white text-slate-950"}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="label">{label}</h3>
        {badge ? <span className="label bg-white px-2 py-[3px] text-brand-600">{badge}</span> : null}
      </div>
      <p className={`jost ${bigSmall ? "text-[36px]" : "t-plan"}`}>{big}</p>
      <ul className={`flex-1 border-b ${rule}`}>
        {items.map((it) => (
          <li key={it} className={`flex gap-3 border-t py-3 text-[15px] leading-snug ${rule} ${highlight ? "text-white" : "text-[#3f4654]"}`}>
            <Icon name="check" className={`mt-0.5 h-4 w-4 ${highlight ? "text-white" : "text-brand-600"}`} />
            {it}
          </li>
        ))}
      </ul>
      <Link href={href} className={`flex h-[50px] items-center justify-between px-5 font-medium transition-colors ${highlight ? "bg-white text-brand-600 hover:bg-slate-50" : "bg-ink text-white hover:bg-slate-800"}`}>
        {cta}
        <Icon name="arrowRight" className="h-4 w-4" />
      </Link>
    </div>
  );
}
