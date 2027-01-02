"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { CLIPS, PICTURES } from "@/content/clips";
import { fill } from "@/lib/fill";
import type { Lang } from "@/lib/i18n";
import { MAIN, num, option, QUIET, Say } from "./kit";
import { AI_ORDER, AMOUNTS, CLIP_KEYS, type ClipKey, type JobsCopy, type Place, type ReceiptKey } from "./texts";

// The practice pieces that work with pictures: receipts, a reel and a product photo.
/* eslint-disable @next/next/no-img-element -- bundled pictures of a fixed size, already small */

/** Where each receipt lies in the photo: left, top, width, height in percent. Comes with the render. */
const BOXES: Record<ReceiptKey, [number, number, number, number]> = {
  r1: [5.2, 25.4, 23.4, 35.5],
  r2: [24.1, 36.5, 26.1, 38.2],
  r3: [49.4, 26.5, 24.5, 34.8],
  r4: [72.5, 35.3, 24.4, 38.9],
};

/** Brings one box to the middle of the frame, as large as it fits, without showing past the edge of the photo. */
function zoom([x, y, w, h]: [number, number, number, number]) {
  const s = Math.max(1, Math.min(94 / w, 94 / h, 3));
  const shift = (at: number, size: number) => Math.min(0, Math.max(100 - 100 * s, 50 - (at + size / 2) * s));
  return `translate(${shift(x, w)}%, ${shift(y, h)}%) scale(${s})`;
}

export function Receipts({ c, lang }: { c: JobsCopy["office"]; lang: Lang }) {
  const [at, setAt] = useState<ReceiptKey | null>(null);
  const [seen, setSeen] = useState<ReceiptKey[]>([]);
  const [fixed, setFixed] = useState(false);
  const shown = (id: ReceiptKey) => (fixed ? AMOUNTS[id].paper : AMOUNTS[id].read);
  const total = c.rows.reduce((sum, r) => sum + shown(r.id), 0);
  const off = at !== null && shown(at) !== AMOUNTS[at].paper;
  const open = (id: ReceiptKey) => { setAt(id); if (!seen.includes(id)) setSeen([...seen, id]); };

  return (
    <div className="grid gap-5 tb:grid-cols-2">
      <div>
        <div className="relative aspect-[4/3] overflow-hidden bg-ink">
          <div className="absolute inset-0 origin-top-left transition-transform duration-500 motion-reduce:transition-none" style={{ transform: at ? zoom(BOXES[at]) : "none" }}>
            <img src={PICTURES.receipts} alt={c.photo} className="h-full w-full object-cover" />
            {c.rows.map((r) => {
              const [x, y, w, h] = BOXES[r.id];
              const left = Math.max(0, x);
              return <button key={r.id} type="button" aria-label={r.name} aria-pressed={at === r.id} onClick={() => open(r.id)} className={`absolute cursor-pointer transition-colors ${at === null ? "hover:bg-brand-600/20" : ""}`} style={{ left: `${left}%`, top: `${y}%`, width: `${Math.min(100, x + w) - left}%`, height: `${h}%` }} />;
            })}
          </div>
          {at ? <button type="button" onClick={() => setAt(null)} className="absolute bottom-2 right-2 inline-flex min-h-11 cursor-pointer items-center bg-ink/85 px-4 text-[16px] font-medium text-white hover:bg-ink">{c.all}</button> : null}
        </div>
        <div className="mt-3">
          <Say room="min-h-[132px]" tone={at === null ? "plain" : off ? "bad" : "good"}>
            <p>{at === null ? c.start : fixed && at === "r1" ? c.done : fill(off ? c.wrong : c.match, { n: num(AMOUNTS[at].paper, lang), k: num(shown(at), lang) })}</p>
            {off ? <button type="button" onClick={() => setFixed(true)} className={`${MAIN} mt-3`}>{c.fix}</button> : null}
          </Say>
        </div>
      </div>
      <div>
        <table className="w-full border-collapse text-[17px]">
          <thead><tr className="text-left text-[15px] text-slate-700"><th scope="col" className="px-3 pb-1 font-medium">{c.head[0]}</th><th scope="col" className="px-3 pb-1 text-right font-medium">{c.head[1]}</th></tr></thead>
          <tbody>
            {c.rows.map((r) => {
              const on = at === r.id;
              const good = seen.includes(r.id) && shown(r.id) === AMOUNTS[r.id].paper;
              return (
                <tr key={r.id} className={`relative border-t border-slate-950/12 transition-colors ${on ? "bg-brand-100" : "hover:bg-brand-50"}`}>
                  <th scope="row" className="p-0 text-left font-normal">
                    <button type="button" aria-pressed={on} onClick={() => open(r.id)} className="block min-h-14 w-full cursor-pointer px-3 py-1.5 text-left after:absolute after:inset-0">
                      <span className="block font-medium leading-snug">{r.name}</span>
                      <span className="block text-[15px] leading-snug text-slate-700">{r.detail}</span>
                    </button>
                  </th>
                  <td className="w-[104px] px-3 text-right font-medium"><span className="inline-flex items-center gap-1.5">{good ? <Icon name="check" className="h-4 w-4 text-emerald-700" /> : null}{num(shown(r.id), lang)}</span></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr className="border-t-2 border-slate-950"><th scope="row" className="px-3 py-2 text-left text-[19px] font-medium">{c.total}</th><td className="px-3 text-right text-[24px] font-medium text-brand-700">{num(total, lang)}</td></tr></tfoot>
        </table>
      </div>
    </div>
  );
}

/** Picture, and where the subject sits from the left, so that the tall frame keeps it. */
const SHOTS: Record<ClipKey, [src: string, from: string]> = {
  raw: [PICTURES.honeyRaw, "62%"],
  white: [PICTURES.honeyWhite, "50%"],
  wood: [PICTURES.honeyWood, "47%"],
  eid: [PICTURES.honeyEid, "50%"],
  ship: [CLIPS.entrepreneur.poster, "55%"],
  desk: [CLIPS.office.poster, "40%"],
};
const LENGTH = 4;
/** One clip is five seconds of the reel, shown at double speed. */
const STEP = 2500;

export function Reel({ c, lang }: { c: JobsCopy["editor"]; lang: Lang }) {
  const [mine, setMine] = useState<ClipKey[]>([]);
  const [cut, setCut] = useState<"mine" | "ai">("mine");
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLDivElement>(null);
  const full = mine.length === LENGTH;
  const order = cut === "ai" ? AI_ORDER : mine;
  const now = order[Math.min(frame, order.length - 1)];

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => { if (frame + 1 < LENGTH) setFrame(frame + 1); else { setPlaying(false); setFrame(0); } }, STEP);
    return () => clearTimeout(id);
  }, [playing, frame, cut]);

  const choose = (k: ClipKey) => {
    const next = mine.includes(k) ? mine.filter((x) => x !== k) : full ? mine : [...mine, k];
    setMine(next); setCut("mine"); setPlaying(false); setFrame(Math.max(0, next.length - 1));
  };
  const show = (which: "mine" | "ai") => { setCut(which); setFrame(0); setPlaying(true); player.current?.scrollIntoView({ block: "nearest" }); };

  return (
    <div className="grid gap-5 tb:grid-cols-[minmax(0,1fr)_230px] tb:grid-rows-[auto_1fr]">
      <div>
        <div role="group" aria-label={c.lead} className="grid grid-cols-3 gap-2">
          {CLIP_KEYS.map((k) => {
            const at = mine.indexOf(k);
            return (
              <button key={k} type="button" aria-pressed={at >= 0} aria-disabled={full && at < 0} onClick={() => choose(k)} className={`flex flex-col text-left transition-colors ${at >= 0 ? "cursor-pointer bg-brand-600 text-white" : full ? "bg-paper text-slate-600" : "cursor-pointer bg-paper hover:bg-brand-100"}`}>
                <span className="relative block aspect-[4/3] w-full overflow-hidden">
                  <img src={SHOTS[k][0]} alt="" className={`h-full w-full object-cover ${full && at < 0 ? "opacity-45" : ""}`} />
                  {at >= 0 ? <span className="absolute left-0 top-0 grid h-9 w-9 place-items-center bg-brand-600 text-[19px] font-medium text-white">{num(at + 1, lang)}</span> : null}
                </span>
                <span className="min-h-[50px] px-2 py-1.5 text-[15px] font-medium leading-tight">{c.clips[k].name}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4">
          <p aria-live="polite" className="text-[16px]">{fill(c.count, { n: num(LENGTH, lang), k: num(mine.length, lang) })}</p>
          {mine.length ? <button type="button" onClick={() => { setMine([]); setCut("mine"); setPlaying(false); setFrame(0); }} className={QUIET}>{c.clear}</button> : null}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["mine", "ai"] as const).map((w) => <button key={w} type="button" disabled={!full} aria-pressed={full && cut === w} onClick={() => show(w)} className={`${option(full && cut === w)} text-center! disabled:cursor-default disabled:text-slate-600 disabled:hover:bg-paper`}>{w === "ai" ? c.ai : c.mine}</button>)}
        </div>
      </div>
      <div ref={player} className="mx-auto w-[230px] scroll-mb-24 tb:row-span-2">
        <div className="relative aspect-[9/16] overflow-hidden bg-ink text-white">
          {now ? (
            <div key={`${cut}${now}${playing}`} className="absolute inset-0">
              <img src={SHOTS[now][0]} alt={c.clips[now].name} className={`h-full w-full object-cover ${playing ? "job-push" : ""}`} style={{ objectPosition: `${SHOTS[now][1]} 50%` }} />
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink via-ink/70 to-transparent px-4 pb-6 pt-20"><p className="text-[20px] font-medium leading-snug">{c.clips[now].caption}</p></div>
            </div>
          ) : <p className="grid h-full place-items-center px-6 text-center text-[17px] leading-snug text-white/85">{c.empty}</p>}
          <div aria-hidden="true" className="absolute inset-x-3 top-3 flex gap-1">
            {Array.from({ length: LENGTH }, (_, i) => <span key={i} className="h-1 flex-1 overflow-hidden bg-white/35">{playing && i < frame ? <span className="block h-full bg-white" /> : playing && i === frame ? <span key={`${cut}${frame}`} className="job-run block h-full bg-white" style={{ animationDuration: `${STEP}ms` }} /> : null}</span>)}
          </div>
        </div>
        <button type="button" disabled={!full} onClick={() => { setFrame(0); setPlaying(!playing); }} className={`${MAIN} w-full`}><Icon name={playing ? "close" : "play"} className="h-5 w-5" />{playing ? c.stop : c.play}</button>
        <p className="mt-1.5 text-center text-[14px] leading-snug text-slate-700">{c.speed}</p>
      </div>
      <div>
        {cut === "ai" && full ? (
          <div className="bg-brand-50 p-4">
            <ol className="space-y-2">{c.why.map((w, i) => <li key={w} className="flex gap-3 text-[16px] leading-snug"><b className={`w-6 shrink-0 self-start text-center font-medium ${playing && frame === i ? "bg-brand-600 text-white" : "text-brand-700"}`}>{num(i + 1, lang)}</b>{w}</li>)}</ol>
            <p className="mt-3 border-t border-brand-700/25 pt-3 text-[16px] leading-snug">{c.left}</p>
            <p className="mt-2 text-[16px] font-medium leading-snug">{fill(c.same, { n: num(LENGTH, lang), k: num(mine.filter((k) => AI_ORDER.includes(k)).length, lang) })}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const PLACES: Place[] = ["white", "wood", "eid"];
const FINISHED: Record<Place, string> = { white: PICTURES.honeyWhite, wood: PICTURES.honeyWood, eid: PICTURES.honeyEid };

/** A product photo before and after, compared by pulling the line between them. */
export function Studio({ c, lang }: { c: JobsCopy["entrepreneur"]; lang: Lang }) {
  const [look, setLook] = useState<Place>("wood");
  const [line, setLine] = useState(50);
  const [held, setHeld] = useState(false);
  const wipe = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wipe.current), []);

  // Starts from the phone photo each time and wipes over to the finished one.
  const choose = (p: Place) => {
    if (p === look) return;
    clearTimeout(wipe.current);
    setLook(p); setHeld(true); setLine(100);
    wipe.current = setTimeout(() => { setHeld(false); setLine(18); }, 60);
  };
  const pull = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setLine(Math.round(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100))));
  };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: line - 5, ArrowDown: line - 5, ArrowRight: line + 5, ArrowUp: line + 5, PageDown: line - 20, PageUp: line + 20, Home: 0, End: 100 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setLine(Math.min(100, Math.max(0, to)));
  };
  const l = c.looks[look];
  const ease = held ? "" : "duration-500 ease-out motion-reduce:transition-none";

  return (
    <div className="grid gap-5 tb:grid-cols-[3fr_2fr]">
      <div
        role="slider" tabIndex={0} aria-label={c.slider} aria-valuemin={0} aria-valuemax={100} aria-valuenow={line} aria-valuetext={`${c.before} ${num(line, lang)}%, ${c.after} ${num(100 - line, lang)}%`}
        onKeyDown={key}
        onPointerDown={(e) => { clearTimeout(wipe.current); e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); pull(e); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pull(e); }}
        onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)}
        className="relative aspect-[4/3] cursor-ew-resize touch-pan-y select-none self-start overflow-hidden bg-ink"
      >
        {PLACES.map((p) => <img key={p} src={FINISHED[p]} alt={p === look ? c.looks[p].alt : ""} draggable={false} className={`absolute inset-0 h-full w-full object-cover ${p === look ? "" : "invisible"}`} />)}
        <img src={PICTURES.honeyRaw} alt="" draggable={false} className={`absolute inset-0 h-full w-full object-cover ${held ? "" : "transition-[clip-path]"} ${ease}`} style={{ clipPath: `inset(0 ${100 - line}% 0 0)` }} />
        <span aria-hidden="true" className={`absolute bottom-2 left-2 bg-ink/85 px-2.5 py-1 text-[15px] font-medium text-white transition-opacity ${line < 20 ? "opacity-0" : ""}`}>{c.before}</span>
        <span aria-hidden="true" className={`absolute bottom-2 right-2 bg-brand-600 px-2.5 py-1 text-[15px] font-medium text-white transition-opacity ${line > 80 ? "opacity-0" : ""}`}>{c.after}</span>
        <span aria-hidden="true" className={`absolute inset-y-0 w-1 -translate-x-1/2 bg-white ${held ? "" : "transition-[left]"} ${ease}`} style={{ left: `${line}%` }}>
          <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center bg-white text-brand-700"><Icon name="chevronRight" className="-mr-1.5 h-5 w-5 rotate-180" /><Icon name="chevronRight" className="-ml-1.5 h-5 w-5" /></span>
        </span>
      </div>
      <div>
        <div role="group" aria-label={c.lead} className="grid gap-2">
          {PLACES.map((p) => <button key={p} type="button" aria-pressed={p === look} onClick={() => choose(p)} className={option(p === look)}>{c.looks[p].name}</button>)}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-[16px] leading-snug">
          <div className="min-h-[88px]"><dt className="text-[15px] font-medium text-brand-700">{c.placeHead}</dt><dd>{l.place}</dd></div>
          <div className="min-h-[88px]"><dt className="text-[15px] font-medium text-brand-700">{c.lightHead}</dt><dd>{l.light}</dd></div>
        </dl>
        <div aria-live="polite" className="mt-2 min-h-[164px] bg-brand-50 px-4 py-3">
          <p className="text-[15px] font-medium text-brand-700">{c.captionHead}</p>
          <p className="mt-1 text-[17px] leading-[1.5]">{l.caption}</p>
        </div>
      </div>
    </div>
  );
}
