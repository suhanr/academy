import type { ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { Icon } from "@/components/ui/Icon";

export const num = (v: number, lang: Lang): string => new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US").format(v);

export const MAIN = "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 bg-brand-600 px-5 text-[17px] font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600";
export const QUIET = "inline-flex min-h-11 cursor-pointer items-center text-[16px] font-medium text-brand-700 underline underline-offset-4 hover:text-brand-600";
export const option = (on: boolean) => `min-h-12 cursor-pointer px-4 py-2.5 text-left text-[17px] font-medium leading-snug transition-colors ${on ? "bg-brand-600 text-white" : "bg-paper text-slate-950 hover:bg-brand-100"}`;

/** What the practice answers; it keeps its room so that nothing below it jumps. */
export function Say({ tone = "plain", room = "min-h-[84px]", children }: { tone?: "plain" | "good" | "bad"; room?: string; children: ReactNode }) {
  return (
    <div aria-live="polite" className={`flex items-start gap-3 px-4 py-3 text-[17px] leading-snug ${room} ${tone === "good" ? "bg-emerald-50 text-emerald-950" : tone === "bad" ? "bg-amber-50 text-amber-950" : "bg-brand-50"}`}>
      {tone === "plain" ? null : <Icon name={tone === "good" ? "check" : "close"} className={`mt-0.5 h-5 w-5 shrink-0 ${tone === "good" ? "text-emerald-700" : "text-amber-700"}`} />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** A line on a page, marked with a highlighter when it is the one to read. */
export function Marked({ on, children }: { on: boolean; children: ReactNode }) {
  return <span className={`box-decoration-clone px-0.5 transition-colors duration-300 ${on ? "bg-[#ffe14d] text-slate-950" : ""}`}>{children}</span>;
}
