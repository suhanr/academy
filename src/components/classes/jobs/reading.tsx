"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import type { Lang } from "@/lib/i18n";
import { MAIN, Marked, num, option, Say } from "./kit";
import type { JobsCopy } from "./texts";

// The practice pieces that work with a page of text: a book and a report.

const PAGE = "bg-[#faf5e8] p-5 text-[16px] leading-[1.75] text-slate-900 shadow-[0_1px_0_#d9cfb4,0_10px_24px_-14px_rgba(1,9,22,.45)]";

/** A book page that asks the questions, and points at the line when an answer is wrong. */
export function Quiz({ c, lang }: { c: JobsCopy["student"]; lang: Lang }) {
  const [at, setAt] = useState(0);
  const [tried, setTried] = useState<number[]>([]);
  const [first, setFirst] = useState(0);
  const q = c.questions[at];
  const right = q !== undefined && tried.includes(q.right);
  const missed = tried.length > 0 && !right;

  const choose = (i: number) => {
    if (right || tried.includes(i)) return;
    if (tried.length === 0 && i === q.right) setFirst(first + 1);
    setTried([...tried, i]);
  };
  const go = (to: number) => { setAt(to); setTried([]); if (to === 0) setFirst(0); };

  return (
    <div className="grid gap-5 tb:grid-cols-2">
      <div className={PAGE}>
        <p className="flex items-baseline justify-between gap-4 border-b border-slate-900/20 pb-2"><b className="text-[20px] font-medium">{c.book}</b><span className="shrink-0 text-[14px] text-slate-700">{c.page}</span></p>
        <svg viewBox="0 0 300 92" aria-hidden="true" className="mt-3 w-full">
          <path d="M0 92h300V74H0z" fill="#8a6a45" opacity=".55" />
          <circle cx="252" cy="24" r="13" fill="#f2b021" />
          <path d="M252 4V0M252 48v-4M232 24h-4M276 24h-4M238 10l-3-3M269 41l-3-3M235 41l3-3M266 10l3-3M222 32 172 46" stroke="#f2b021" strokeWidth="2.500" fill="none" />
          <path d="M150 76c0-18-1-30 0-46" stroke="#2f7a3a" strokeWidth="4" fill="none" />
          <path d="M150 52c-24 0-36-14-38-32 22 0 38 12 38 32zM150 44c22 0 34-14 35-32-20 1-35 13-35 32z" fill="#4c9f50" />
          <path d="M150 76c-8 2-14 7-18 13M150 76c8 2 14 7 18 13M150 76v14" stroke="#6b4d2e" strokeWidth="2.500" fill="none" />
        </svg>
        <p className="mt-3">{c.lines.map((l, i) => <span key={l}><Marked on={missed && q.line === i}>{l}</Marked> </span>)}</p>
        <p className="mt-3 border border-brand-700/40 px-2 py-1.5 text-center text-[15px] text-brand-700">{c.formula}</p>
      </div>
      <div className="flex flex-col">
        {q ? (
          <>
            <p className="text-[16px] font-medium text-brand-700">{num(at + 1, lang)}/{num(c.questions.length, lang)}</p>
            <h4 className="mt-1 min-h-[58px] text-[21px] font-medium leading-snug">{q.q}</h4>
            <div role="group" aria-label={q.q} className="mt-3 grid gap-2">
              {q.choices.map((x, i) => {
                const was = tried.includes(i);
                return (
                  <button key={x} type="button" aria-disabled={right || was} onClick={() => choose(i)} className={`flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-left text-[17px] font-medium leading-snug transition-colors ${was ? (i === q.right ? "bg-emerald-700 text-white" : "bg-amber-50 text-amber-950 line-through") : right ? "bg-paper text-slate-600" : "cursor-pointer bg-paper hover:bg-brand-100"}`}>
                    {x}
                    {was ? <Icon name={i === q.right ? "check" : "close"} className="h-5 w-5 shrink-0" /> : null}
                  </button>
                );
              })}
            </div>
            <div className="mt-3">
              {right ? <Say tone="good" room="min-h-[96px]">{q.why}</Say> : missed ? <Say tone="bad" room="min-h-[96px]">{c.miss}</Say> : <div aria-live="polite" className="min-h-[96px]" />}
            </div>
            <button type="button" disabled={!right} onClick={() => go(at + 1)} className={`${MAIN} mt-3 w-full`}>{at + 1 < c.questions.length ? c.next : c.end}<Icon name="arrowRight" className="h-5 w-5" /></button>
          </>
        ) : (
          <div aria-live="polite" className="flex flex-1 flex-col justify-center bg-brand-600 p-6 text-white min-h-[360px]">
            <p className="jost text-[72px] leading-none!">{num(first, lang)}/{num(c.questions.length, lang)}</p>
            <p className="mt-3 text-[20px] font-medium leading-snug">{fill(c.score, { n: num(c.questions.length, lang), k: num(first, lang) })}</p>
            <button type="button" onClick={() => go(0)} className="mt-6 min-h-12 cursor-pointer bg-white px-5 text-[17px] font-medium text-brand-700 transition-colors hover:bg-brand-50">{c.again}</button>
          </div>
        )}
      </div>
    </div>
  );
}

const BARS = [34, 48, 42, 66, 78, 90];

/** A summary checked against its report: every claim is either on the page or it is not. */
export function Sources({ c, lang }: { c: JobsCopy["researcher"]; lang: Lang }) {
  const [at, setAt] = useState<number | null>(null);
  const [seen, setSeen] = useState<number[]>([]);
  const claim = at === null ? null : c.claims[at];
  const all = seen.length === c.claims.length;
  return (
    <div className="grid gap-5 tb:grid-cols-2">
      <div className={`${PAGE} bg-white! outline outline-slate-200`}>
        <p className="text-[14px] font-medium text-brand-700">{c.kind}</p>
        <p className="text-[21px] font-medium leading-snug">{c.paper}</p>
        <p className="mt-3">{c.lines.slice(0, 2).map((l, i) => <span key={l}><Marked on={claim?.line === i}>{l}</Marked> </span>)}</p>
        <figure className="my-4">
          <div aria-hidden="true" className="flex h-[92px] items-end gap-2 border-b border-l border-slate-900/60 pl-2">
            {BARS.map((h, i) => <span key={h} className={`flex-1 ${i > 2 ? "bg-brand-700" : "bg-brand-300"}`} style={{ height: `${h}%` }} />)}
          </div>
          <figcaption className="mt-1 text-[14px] leading-snug text-slate-700">{c.chart}</figcaption>
        </figure>
        <p>{c.lines.slice(2).map((l, i) => <span key={l}><Marked on={claim?.line === i + 2}>{l}</Marked> </span>)}</p>
      </div>
      <div>
        <ol className="grid gap-2">
          {c.claims.map((x, i) => {
            const was = seen.includes(i);
            const gone = was && x.line === null;
            return (
              <li key={x.text}>
                <button type="button" aria-pressed={i === at} onClick={() => { setAt(i); if (!was) setSeen([...seen, i]); }} className={`flex w-full items-start gap-3 ${option(i === at)}`}>
                  <span className="w-4 shrink-0">{num(i + 1, lang)}</span>
                  <span className={`flex-1 ${gone ? "line-through decoration-1" : ""}`}>{x.text}</span>
                  {was ? <Icon name={gone ? "close" : "check"} className={`mt-0.5 h-5 w-5 shrink-0 ${i === at ? "" : gone ? "text-red-700" : "text-emerald-700"}`} /> : null}
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-3">
          <Say room="min-h-[166px]" tone={claim === null ? "plain" : claim.line === null ? "bad" : "good"}>
            <p>{claim === null ? c.start : claim.line === null ? c.none : c.here}</p>
            {all ? <p className="mt-2 font-medium">{c.end}</p> : null}
          </Say>
        </div>
      </div>
    </div>
  );
}
