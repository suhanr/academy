"use client";

import { useState } from "react";

export type Step = { id: string; number: string; title: string; stage: number };
const SHADE = ["#0a56b4", "#2a78e6", "#6ea6f6", "#b6d2f9"];

/** The whole course as a stair from the first class to the last. A step opens its row in the list below. */
export function Steps({ steps, stages, label, hint }: { steps: Step[]; stages: { title: string; subtitle: string; count: number }[]; label: string; hint: string }) {
  const [at, setAt] = useState<number | null>(null);
  const open = (id: string) => {
    const row = document.getElementById(id);
    const details = row?.querySelector("details");
    if (!row || !details) return;
    details.open = true;
    // The row that was open closes first, and the page under it moves up.
    requestAnimationFrame(() => row.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  };
  const s = at === null ? null : steps[at];
  return (
    <nav aria-label={label} className="mt-14">
      <p className="min-h-16 text-[20px] font-medium leading-snug tb:min-h-9 tb:text-[24px]" aria-hidden="true">{s ? `${s.number}. ${s.title}` : hint}</p>
      <ol className="mt-3 flex h-[170px] items-end gap-[2px] tb:h-[240px] tb:gap-1" onPointerLeave={() => setAt(null)}>
        {steps.map((x, i) => (
          <li key={x.id} className="h-full min-w-0 flex-1">
            <button type="button" aria-label={`${x.number}. ${x.title}`} onClick={() => open(x.id)} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="group flex h-full w-full cursor-pointer items-end">
              <span className={`flex w-full items-end justify-center pb-2 text-[14px] font-medium tb:text-[18px] ${x.stage > 1 ? "text-slate-950" : "text-white"} ${i === at ? "outline-2 -outline-offset-2 outline-white" : ""}`} style={{ height: `${22 + (78 * (i + 1)) / steps.length}%`, background: SHADE[Math.min(x.stage, SHADE.length - 1)] }}>{x.number}</span>
            </button>
          </li>
        ))}
      </ol>
      <ul className={`mt-3 flex gap-[2px] tb:gap-1 ${stages.length > 5 ? "max-tb:hidden" : ""}`} aria-hidden="true">
        {stages.map((g) => (
          <li key={g.title} className="min-w-0 basis-0 border-t border-white/30 pt-2" style={{ flexGrow: g.count }}>
            <span className="block text-[14px] font-medium leading-tight tb:text-[18px]">{g.subtitle}</span>
            <span className="mt-0.5 hidden text-[15px] text-white/75 tb:block">{g.title}</span>
          </li>
        ))}
      </ul>
    </nav>
  );
}
