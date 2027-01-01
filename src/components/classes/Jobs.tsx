"use client";

import { useRef, useState, type CSSProperties } from "react";
import { ProfessionArt } from "@/components/art/ProfessionArt";
import type { Job, JobResult } from "@/components/classes/jobs";
import { Icon } from "@/components/ui/Icon";

export type JobsText = { pick: string; desk: string; say: string; go: string; next: string; tap: string; yours: string; note: string };

/** Parts of a result come up one after the other. */
const rise = (i: number): { className: string; style: CSSProperties } => ({ className: "job-rise", style: { animationDelay: `${i * 90}ms` } });

function Result({ result, tap }: { result: JobResult; tap: string }) {
  switch (result.kind) {
    case "quiz":
      return (
        <div className="space-y-2">
          {result.items.map(([q, a], i) => (
            <div key={q} {...rise(i)}>
              <details className="group bg-white text-slate-950">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 p-4 text-[18px] font-medium leading-snug [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="jost text-[28px] leading-none text-brand-600">?</span>
                  <span className="flex-1">{q}</span>
                  <Icon name="chevronDown" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="bg-brand-50 px-4 py-3 text-[18px] leading-snug">{a}</p>
              </details>
            </div>
          ))}
          <p className="pt-1 text-[16px] text-white">{tap}</p>
        </div>
      );
    case "points":
      return (
        <dl className="space-y-2">
          {result.items.map(([label, text], i) => (
            <div key={label} className={`bg-white p-4 text-slate-950 ${rise(i).className}`} style={rise(i).style}>
              <dt className="text-[16px] font-medium text-brand-700">{label}</dt>
              <dd className="mt-0.5 text-[20px] font-medium leading-snug">{text}</dd>
            </div>
          ))}
        </dl>
      );
    case "letter":
      return (
        <div className={`bg-white p-5 text-slate-950 tb:p-7 ${rise(0).className}`}>
          <p className="border-b border-slate-950/16 pb-3 text-[19px] font-medium leading-snug">{result.subject}</p>
          {result.body.map((p, i) => (
            <p key={p} className={`mt-3 text-[17px] leading-[1.6] ${rise(i + 1).className}`} style={rise(i + 1).style}>{p}</p>
          ))}
          <span aria-hidden="true" className="ml-auto mt-8 block w-32 border-t border-dashed border-slate-950/50" />
        </div>
      );
    case "levels":
      return (
        <ul className="space-y-2">
          {result.items.map(([label, word, share], i) => (
            <li key={label} className={`bg-white p-4 text-slate-950 ${rise(i).className}`} style={rise(i).style}>
              <span className="flex justify-between gap-4 text-[18px] font-medium leading-snug">
                <span>{label}</span>
                <span className="text-brand-700">{word}</span>
              </span>
              <span aria-hidden="true" className="mt-3 block h-3 bg-slate-950/8">
                <span className={`job-fill block h-full ${share > 0.5 ? "bg-brand-600" : "bg-brand-300"}`} style={{ width: `${share * 100}%`, animationDelay: `${i * 90 + 150}ms` }} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "week":
      return (
        <table className={`w-full border-separate border-spacing-1 bg-white p-3 text-slate-950 tb:p-5 ${rise(0).className}`}>
          <thead>
            <tr>
              <td />
              {result.signs.map((s, d) => <th key={d} scope="col" className="w-[9.5%] pb-1 text-center text-[15px] font-medium">{s}</th>)}
            </tr>
          </thead>
          <tbody>
            {result.items.map(([subject, days], i) => (
              <tr key={subject}>
                <th scope="row" className="pr-1 text-left text-[16px] font-medium leading-tight">{subject}</th>
                {result.signs.map((_, d) => (
                  <td key={d} className={`h-10 text-center ${days.includes(d) ? "" : "bg-slate-950/5"}`}>
                    {days.includes(d) ? <span className={`flex h-10 items-center justify-center bg-brand-600 text-white ${rise(0).className}`} style={{ animationDelay: `${150 + i * 90 + d * 30}ms` }}><Icon name="check" className="h-4 w-4" /></span> : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "doses":
      return (
        <div className="space-y-2 text-slate-950">
          <ul className="grid grid-cols-3 gap-2">
            {result.times.map(([time, text, on], i) => (
              <li key={time} className={`p-4 text-center ${on ? "bg-white" : "bg-white/20 text-white"} ${rise(i).className}`} style={rise(i).style}>
                <span className="block text-[17px] font-medium">{time}</span>
                <span className="mt-1 block text-[28px] font-medium leading-tight">{text}</span>
              </li>
            ))}
          </ul>
          <ul className={`space-y-3 bg-white p-5 text-[18px] leading-snug ${rise(3).className}`} style={rise(3).style}>
            {result.lines.map((l) => (
              <li key={l} className="flex gap-3"><Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />{l}</li>
            ))}
          </ul>
        </div>
      );
    case "chat":
      return (
        <div className="space-y-2 text-[18px] leading-snug">
          <p className={`mr-10 bg-white/20 p-4 text-white ${rise(0).className}`}>{result.asks}</p>
          {result.reply.map((r, i) => (
            <p key={r} className={`ml-10 bg-white p-4 text-slate-950 ${rise(i + 2).className}`} style={rise(i + 2).style}>{r}</p>
          ))}
        </div>
      );
  }
}

/** Pick a profession, see what lies on its desk, and hand it to the AI. */
export function Jobs({ jobs, text }: { jobs: Job[]; text: JobsText }) {
  const [at, setAt] = useState(0);
  const [done, setDone] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const job = jobs[at]!;

  const pick = (i: number) => {
    setAt(i);
    setDone(false);
    const box = rail.current;
    const tile = box?.children[i] as HTMLElement | undefined;
    if (box && tile) box.scrollTo({ left: tile.offsetLeft - (box.clientWidth - tile.clientWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div className="mt-8">
      <div ref={rail} role="group" aria-label={text.pick} className="relative -mx-[var(--page-x,20px)] flex gap-2 overflow-x-auto px-[var(--page-x,20px)] py-1 [scrollbar-width:none] tb:mx-0 tb:grid tb:grid-cols-4 tb:overflow-visible tb:px-0 dt:grid-cols-8">
        {jobs.map((j, i) => (
          <button key={j.name} type="button" aria-pressed={i === at} onClick={() => pick(i)} className={`flex w-[132px] shrink-0 cursor-pointer flex-col p-3 text-left text-white transition-colors tb:w-auto ${i === at ? "bg-brand-600" : "bg-[#172033] hover:bg-[#24304a]"}`}>
            <ProfessionArt index={i} className={`w-full transition-opacity ${i === at ? "" : "job-still opacity-70"}`} />
            <span className="mt-2 text-[17px] font-medium leading-snug">{j.name}</span>
          </button>
        ))}
      </div>

      <div className="mt-2 grid dt:grid-cols-[5fr_7fr]">
        <div className="flex flex-col bg-white p-5 text-slate-950 tb:p-8">
          <p className="text-[16px] font-medium text-brand-700">{text.desk}</p>
          <ul key={at} className="mt-3 space-y-2">
            {job.raw.map((line, i) => (
              <li key={line} className={`bg-paper px-4 py-2.5 text-[17px] leading-snug ${rise(i).className}`} style={rise(i).style}>{line}</li>
            ))}
          </ul>
          <p className="mt-6 text-[16px] font-medium text-brand-700">{text.say}</p>
          <p className="mt-1 text-[22px] font-medium leading-[1.4]">{job.ask}</p>
          <div className="mt-auto pt-6">
            <button type="button" onClick={() => (done ? pick((at + 1) % jobs.length) : setDone(true))} className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-4 px-5 text-[18px] font-medium text-white transition-colors ${done ? "bg-slate-950 hover:bg-slate-800" : "bg-brand-600 hover:bg-brand-700"}`}>
              {done ? text.next : text.go}
              <Icon name="arrowRight" className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div aria-live="polite" className="flex flex-col justify-center bg-brand-600 p-5 text-white tb:min-h-[500px] tb:p-8">
          {done ? (
            <div key={at}>
              <h3 className="text-[24px] font-medium leading-snug tb:text-[28px]">{job.title}</h3>
              <div className="mt-4"><Result result={job.result} tap={text.tap} /></div>
              <p className="mt-4 text-[17px] leading-snug"><span className="font-medium">{text.yours}</span> {job.yours}</p>
            </div>
          ) : (
            <ProfessionArt index={at} className="mx-auto w-full max-w-[260px] tb:max-w-[480px]" />
          )}
        </div>
      </div>
      <p className="mt-3 text-[16px] text-white/75">{text.note}</p>
    </div>
  );
}
