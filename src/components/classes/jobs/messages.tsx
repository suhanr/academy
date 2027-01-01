"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import type { Lang } from "@/lib/i18n";
import { num, Say } from "./kit";
import type { JobsCopy } from "./texts";

// The practice pieces that work with a message: a viral notice and a reply to a client.

/** So many clues are enough to give a verdict. */
const ENOUGH = 3;

export function Notice({ c, lang }: { c: JobsCopy["journalist"]; lang: Lang }) {
  const [at, setAt] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const clues = c.rows.filter((r) => r.clue);
  const found = clues.filter((r) => seen.includes(r.id)).length;
  const row = c.rows.find((r) => r.id === at);
  const enough = found >= ENOUGH;
  const line = (id: string, look: string) => {
    const r = c.rows.find((x) => x.id === id);
    if (!r) return null;
    const was = seen.includes(id);
    return (
      <button type="button" aria-pressed={at === id} onClick={() => { setAt(id); if (!was) setSeen([...seen, id]); }} className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-2 py-1.5 leading-snug transition-colors ${look} ${was ? (r.clue ? "bg-red-100 text-red-950" : "bg-emerald-50") : "hover:bg-brand-50"} ${at === id ? "outline-2 outline-brand-600" : ""}`}>
        <span className="flex-1">{r.text}</span>
        <Icon name={r.clue ? "close" : "check"} className={`h-5 w-5 shrink-0 ${was ? (r.clue ? "text-red-700" : "text-emerald-700") : "invisible"}`} />
      </button>
    );
  };
  return (
    <div className="grid gap-5 tb:grid-cols-2">
      <div className="self-start border-[6px] border-ink bg-white">
        <p className="bg-ink px-3 pb-1.5 text-center text-[14px] font-medium text-white">{c.stamp}</p>
        <div className="flex items-center gap-3 px-3 pt-3">
          <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-red-700 text-white"><Icon name="megaphone" className="h-5 w-5" /></span>
          <p className="text-[16px] font-medium leading-tight">{c.account}<span className="mt-0.5 block text-[14px] font-normal text-slate-700">{c.time}</span></p>
        </div>
        <p className="px-3 pt-2 text-[16px]">{c.post}</p>
        <div className="px-1">{line("source", "text-left text-[16px]")}</div>
        <div className="m-3 mt-2 border border-slate-400 bg-[#fbfaf6] p-2 text-[16px] shadow-[0_6px_18px_-10px_rgba(1,9,22,.5)]">
          {line("title", "text-center text-[19px] font-medium")}
          <div className="grid grid-cols-2 gap-1 text-[15px]">{line("memo", "text-left")}{line("date", "text-left")}</div>
          {line("spelling", "mt-1 text-left")}
          {line("subject", "mt-1 text-left")}
          <div className="ml-auto mt-2 w-3/5">{line("sign", "text-right")}</div>
        </div>
      </div>
      <div>
        <p className="text-[18px] font-medium">{fill(c.found, { n: num(clues.length, lang), k: num(found, lang) })}</p>
        <div aria-hidden="true" className="mt-2 flex gap-1.5">{clues.map((r, i) => <span key={r.id} className={`h-2.5 flex-1 transition-colors ${i < found ? "bg-brand-600" : "bg-slate-200"}`} />)}</div>
        <div className="mt-3">
          <Say room="min-h-[130px]" tone={!row ? "plain" : row.clue ? "bad" : "good"}>
            {row ? <>{row.clue ? null : <p className="font-medium">{c.fine}</p>}<p>{row.why}</p></> : <p>{c.lead}</p>}
          </Say>
        </div>
        <div aria-live="polite" className="mt-3 min-h-[264px] tb:min-h-[240px]">
          {enough ? (
            <div className="job-rise bg-ink p-4 text-white">
              <p className="text-[19px] font-medium leading-snug">{c.verdict}</p>
              <p className="mt-3 text-[16px] text-white/80">{c.checkHead}</p>
              <ul className="mt-1.5 space-y-1.5 text-[17px] leading-snug">{c.check.map((x) => <li key={x} className="flex gap-2.5"><Icon name="arrowRight" className="mt-1 h-4 w-4 shrink-0 text-sky-300" />{x}</li>)}</ul>
            </div>
          ) : <p className="text-[16px] text-slate-700">{fill(c.more, { n: num(ENOUGH - found, lang) })}</p>}
        </div>
      </div>
    </div>
  );
}

/** A reply that grows one part at a time, each with its reason. */
export function Proposal({ c }: { c: JobsCopy["freelancer"] }) {
  const [on, setOn] = useState<number[]>([]);
  const [last, setLast] = useState<number | null>(null);
  const toggle = (i: number) => {
    if (on.includes(i)) { setOn(on.filter((x) => x !== i)); setLast(null); } else { setOn([...on, i]); setLast(i); }
  };
  const all = on.length === c.parts.length;
  return (
    <div className="grid gap-5 tb:grid-cols-2">
      <div>
        <p className="text-[15px] font-medium text-brand-700">{c.client}</p>
        <p lang="en" className="mt-1.5 bg-paper px-4 py-3 text-[17px] leading-[1.5]">{c.message}</p>
        <div role="group" aria-label={c.lead} className="mt-4 grid gap-2">
          {c.parts.map((p, i) => {
            const has = on.includes(i);
            return (
              <button key={p.name} type="button" aria-pressed={has} onClick={() => toggle(i)} className={`flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[17px] font-medium leading-snug transition-colors ${has ? "bg-brand-600 text-white" : "bg-paper hover:bg-brand-100"}`}>
                <Icon name={has ? "check" : "plus"} className="h-5 w-5 shrink-0" />
                <span className="flex-1">{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col">
        <p className="text-[15px] font-medium text-brand-700">{c.yourReply}</p>
        <div lang="en" aria-live="polite" className="mt-1.5 min-h-[372px] flex-1 border border-slate-300 bg-white p-4 text-[17px] leading-[1.5] tb:min-h-[390px]">
          {on.length === 0 ? <p className="text-slate-700">{c.before}</p> : c.parts.map((p, i) => (on.includes(i) ? <p key={p.name} className={`job-rise mb-3 border-l-4 pl-3 transition-colors duration-500 ${last === i ? "border-brand-600" : "border-transparent"}`}>{p.text}</p> : null))}
        </div>
        <div className="mt-3">
          <Say room="min-h-[166px]" tone={on.length === 0 ? "bad" : all ? "good" : "plain"}>
            <p>{on.length === 0 ? c.beforeWhy : last === null ? c.lead : c.parts[last].why}</p>
            {all ? <p className="mt-2 font-medium">{c.done}</p> : null}
          </Say>
        </div>
      </div>
    </div>
  );
}
