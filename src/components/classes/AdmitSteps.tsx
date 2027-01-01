import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import type { MessageKey } from "@/lib/i18n";

/** A small picture of what each step looks like on the site. */
const SCENES: Record<"1" | "2" | "3" | "4", (t: (key: MessageKey) => string) => ReactNode> = {
  "1": () => (
    <span className="grid grid-cols-4 gap-1.5">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className={`flex h-7 w-7 items-center justify-center ${i === 1 || i === 6 ? "bg-white text-brand-600" : "bg-white/20"}`}>{i === 1 || i === 6 ? <Icon name="check" className="h-4 w-4" /> : null}</span>
      ))}
    </span>
  ),
  "2": () => (
    <span className="block w-32 bg-white p-2.5 text-slate-950">
      <span className="block text-[22px] font-medium leading-none text-brand-600">৳</span>
      <span className="mt-2 flex h-7 items-center gap-1 border border-slate-950/30 px-2 text-[14px]">TrxID<span className="admit-caret h-4 w-0.5 bg-brand-600" /></span>
    </span>
  ),
  "3": () => <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-brand-600"><Icon name="check" className="h-9 w-9" /></span>,
  "4": (t) => (
    <span className="inline-flex items-center gap-2 bg-white px-3 py-2.5 text-[15px] font-medium text-brand-700"><Icon name="video" className="h-5 w-5" />{t("class.home.step4Button")}</span>
  ),
};

/** The way in, step by step: a picture, two or three words, and one line. */
export function AdmitSteps({ free, n, t }: { free: boolean; n: (v: number) => string; t: (key: MessageKey) => string }) {
  const steps = free ? (["1", "4"] as const) : (["1", "2", "3", "4"] as const);
  return (
    <ol className={`mt-6 grid gap-2 tb:grid-cols-2 ${free ? "" : "dt:grid-cols-4"}`}>
      {steps.map((k, i) => (
        <li key={k} className="flex bg-white tb:flex-col">
          <span aria-hidden="true" className="relative flex w-[148px] shrink-0 items-center justify-center overflow-hidden bg-brand-600 p-2 text-white tb:h-[132px] tb:w-auto dt:h-[184px]">{SCENES[k](t)}</span>
          <div className="min-w-0 p-4 tb:p-5">
            <h4 className="text-[20px] font-medium leading-snug tb:text-[22px]"><span className="text-brand-600">{n(i + 1)}.</span> {t(`class.home.step${k}Name`)}</h4>
            <p className="mt-1 text-[16px] leading-[1.5] text-[#3f4654] tb:text-[17px]">{t(`class.home.step${k}`)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
