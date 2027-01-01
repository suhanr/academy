"use client";

import Link from "next/link";
import { useState } from "react";
import { Head, TitleRow } from "@/components/home/Section";
import { LAB_PARTS, labAnswer, type LabCase, type LabPart } from "@/components/home/lab-cases";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import type { Lang } from "@/lib/i18n";

export type LabText = {
  name: string;
  /** The bracketed note on the right; the live site has none. */
  meta?: string;
  title: string;
  lead: string;
  jobs: string;
  prompt: string;
  partsLabel: string;
  parts: Record<LabPart, string>;
  answer: string;
  said: string;
  point: string;
  none: string;
  left: string;
  sample: string;
  done: string;
};

/** Add the four parts one by one and watch the same request get a better answer. Nothing is sent anywhere. */
export function Lab({ index, cases, text, doneHref, lang }: { index: string; cases: LabCase[]; text: LabText; doneHref: string; lang: Lang }) {
  const [who, setWho] = useState(0);
  const [on, setOn] = useState<Partial<Record<LabPart, boolean>>>({});
  const c = cases[who];
  const said = LAB_PARTS.filter((p) => on[p]).length;
  const n = (v: number) => formatNumber(v, lang);
  const answer = labAnswer(c, on);
  return (
    <section id="lab" aria-labelledby="lab-title" className="px-page pb-10 pt-24">
      <Head index={index} title={text.name} note={text.meta} />
      <TitleRow id="lab-title" title={text.title} lead={text.lead} />
      <div className="mt-12 grid gap-5 dt:grid-cols-2">
        <div className="flex flex-col bg-brand-600 p-5 tb:p-7">
          <div className="flex flex-wrap gap-2" role="group" aria-label={text.jobs}>
            {cases.map((x, i) => (
              <button
                key={x.tab}
                type="button"
                aria-pressed={i === who}
                onClick={() => {
                  setWho(i);
                  setOn({});
                }}
                className={`h-11 cursor-pointer px-4 text-[15px] font-medium transition-colors ${i === who ? "bg-white text-brand-600" : "bg-white/15 text-white hover:bg-white/25"}`}
              >
                {x.tab}
              </button>
            ))}
          </div>
          <p className="label mt-7 text-white/75 max-dt:hidden">{text.prompt}</p>
          <p className="jost mt-2 text-[28px] leading-[1.3]! tb:text-[34px] max-dt:hidden">{c.ask}</p>
          <div className="mt-4 flex flex-1 flex-col justify-end gap-2 dt:mt-6" role="group" aria-label={text.partsLabel}>
            {LAB_PARTS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={!!on[p]}
                onClick={() => setOn((s) => ({ ...s, [p]: !s[p] }))}
                className={`grid min-h-14 w-full cursor-pointer grid-cols-[4.2rem_1fr_2rem] items-center gap-3 px-3 py-2 text-left transition-colors ${on[p] ? "bg-white text-slate-950" : "bg-ink/25 text-white hover:bg-ink/40"}`}
              >
                <span className={`label ${on[p] ? "text-brand-600" : "text-white/75"}`}>{text.parts[p]}</span>
                <span className="text-[15px] leading-snug tb:text-[16px]">{c.parts[p]}</span>
                <span aria-hidden="true" className={`grid h-8 w-8 place-items-center ${on[p] ? "bg-brand-600 text-white" : "bg-white text-brand-600"}`}>
                  <Icon name={on[p] ? "check" : "plus"} className="h-4 w-4" />
                </span>
              </button>
            ))}
          </div>
        </div>
        {/* On phones the answer comes first and keeps its height, so the parts under it never move away from the finger. */}
        <div className="flex min-h-[600px] flex-col bg-white p-5 text-slate-950 max-[360px]:min-h-[680px] max-dt:order-first tb:min-h-[450px] tb:p-7">
          <p className="jost mb-4 border-b border-slate-950/15 pb-3 text-[24px] leading-[1.3]! dt:hidden">{c.ask}</p>
          <div className="flex items-center justify-between gap-4">
            <p className="label text-[#3f4654]">{text.answer}</p>
            <span className="flex items-center gap-1.5" role="img" aria-label={text.said.replace("{n}", n(said))}>
              {LAB_PARTS.map((p) => (
                <span key={p} className={`h-3 w-7 transition-colors ${on[p] ? "bg-brand-600" : "bg-slate-200"}`} />
              ))}
            </span>
          </div>
          <div aria-live="polite" className={`mt-4 flex-1 text-[17px] leading-[1.6] dt:mt-6 dt:text-[19px] ${said === 0 ? "text-[#5b6678]" : ""}`}>
            <p key={`lead-${who}-${!!on.role}`} className="rise">
              {answer.lead}
            </p>
            <div key={`body-${who}-${!!on.ctx}-${!!on.task}-${!!on.fmt}`} className="rise mt-4">
              {answer.list ? (
                <ul className="border-b border-slate-950/15">
                  {answer.lines.map(([head, line]) => (
                    <li key={line} className="grid grid-cols-[auto_1fr] gap-4 border-t border-slate-950/15 py-3">
                      <span className="min-w-16 font-semibold text-brand-600 tb:min-w-20">{head || text.point}</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{answer.lines.map((l) => l[1]).join(" ")}</p>
              )}
            </div>
          </div>
          {said === LAB_PARTS.length ? (
            <Link href={doneHref} className="rise mt-6 flex min-h-14 items-center justify-between gap-4 bg-ink px-5 py-2 font-medium text-white transition-colors hover:bg-brand-600">
              {text.done}
              <Icon name="arrowRight" className="h-5 w-5" />
            </Link>
          ) : (
            <p className="mt-6 border-t border-slate-950/15 pt-4 text-[15px] text-[#3f4654]">
              {said === 0 ? text.none : text.left.replace("{n}", n(LAB_PARTS.length - said))} {text.sample}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
