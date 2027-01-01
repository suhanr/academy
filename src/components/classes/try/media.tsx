"use client";

import { useEffect, useState } from "react";
import { bn, chip, Pick, primary, quiet, Try } from "./kit";
import { Scene, type Light, type SceneLook } from "./Scene";

// ---------- Pictures ----------

const LIGHT: Record<Light, string> = { noon: "দুপুরের রোদে", evening: "সন্ধ্যার আলোয়", rain: "বৃষ্টির মধ্যে" };

export function PictureWords() {
  const [look, setLook] = useState<SceneLook>({ light: "noon", near: false, line: false });
  const words = [LIGHT[look.light], look.near ? "খুব কাছ থেকে দেখা, কাপ থেকে ধোঁয়া উঠছে" : "রাস্তার ওপার থেকে দেখা", look.line ? "কালো কলমে আঁকা, কোনো রং নেই" : "রঙিন, বইয়ের ছবির মতো আঁকা"];
  return (
    <Try title="একটা করে কথা বদলান, ছবিটা দেখুন" note="ছবিটা বোঝানোর জন্য আঁকা। ক্লাসে আসল টুলে বানাবেন।">
      <Scene {...look} label={`রাস্তার পাশে একটা চায়ের দোকান, ${words.join(", ")}`} className="aspect-video w-full border border-slate-300" />
      <p className="mt-4 bg-paper p-4 text-[17px] leading-relaxed" aria-live="polite">
        রাস্তার পাশে একটা চায়ের দোকান, {words.map((w, i) => <span key={i}><b className="font-medium text-brand-700">{w}</b>{i < 2 ? ", " : "।"}</span>)}
      </p>
      <div className="mt-4 space-y-2">
        <Pick label="আলো" value={look.light} onPick={(light) => setLook({ ...look, light })} options={[["noon", "দুপুর"], ["evening", "সন্ধ্যা"], ["rain", "বৃষ্টি"]]} />
        <div className="flex flex-wrap gap-2">
          <Pick label="দূরত্ব" value={look.near ? "near" : "far"} onPick={(v) => setLook({ ...look, near: v === "near" })} options={[["far", "দূর থেকে"], ["near", "কাছ থেকে"]]} />
          <Pick label="ধরন" value={look.line ? "line" : "color"} onPick={(v) => setLook({ ...look, line: v === "line" })} options={[["color", "রঙিন"], ["line", "কলমে আঁকা"]]} />
        </div>
      </div>
    </Try>
  );
}

// ---------- A video, shot by shot ----------

const SHOTS: { sec: number; name: string; say: string; how: string; look: SceneLook; title?: boolean }[] = [
  { sec: 5, name: "রাস্তা আর দোকান", say: "এই মোড়ে ২০ বছর ধরে একটা দোকান।", how: "ফোনে তুলুন। আসল জায়গা দেখালে মানুষ বিশ্বাস করে।", look: { light: "noon", near: false, line: false } },
  { sec: 6, name: "কাপে গরম চা", say: "সকাল ছয়টায় প্রথম কাপ।", how: "ফোনে তুলুন, খুব কাছ থেকে।", look: { light: "noon", near: true, line: false } },
  { sec: 7, name: "বৃষ্টির দিন", say: "ঝড়বৃষ্টিতেও দোকান বন্ধ থাকে না।", how: "এআই দিয়ে বানান। বৃষ্টির জন্য বসে থাকতে হবে না।", look: { light: "rain", near: false, line: false } },
  { sec: 7, name: "সন্ধ্যার আড্ডা", say: "সন্ধ্যায় পুরো পাড়া এখানেই।", how: "ফোনে তুলুন। মানুষের মুখ এআই দিয়ে বানাবেন না।", look: { light: "evening", near: false, line: false } },
  { sec: 5, name: "নাম আর ঠিকানা", say: "আজ বিকেলে চলে আসুন।", how: "এডিট করার সময় লেখা বসান।", look: { light: "evening", near: true, line: false }, title: true },
];

export function Storyboard() {
  const [at, setAt] = useState(0);
  const s = SHOTS[at];
  const from = SHOTS.slice(0, at).reduce((a, x) => a + x.sec, 0);
  return (
    <Try title="একটা ৩০ সেকেন্ডের ভিডিও, পাঁচটা শটে" note="নমুনা গল্প। ছবিগুলো আঁকা।">
      <div className="relative">
        <Scene {...s.look} label={s.name} className="aspect-video w-full" />
        {s.title ? <p className="absolute inset-0 grid place-items-center bg-ink/60 text-center text-[24px] font-medium text-white tb:text-[34px]">মোড়ের চায়ের দোকান</p> : null}
        <p className="absolute inset-x-0 bottom-0 bg-ink/75 px-4 py-2 text-center text-[16px] text-white tb:text-[19px]">{s.say}</p>
      </div>
      <div className="mt-3 flex gap-1" role="group" aria-label="শটগুলো">
        {SHOTS.map((x, i) => (
          <button key={x.name} type="button" aria-pressed={i === at} aria-label={`শট ${bn(i + 1)}: ${x.name}, ${bn(x.sec)} সেকেন্ড`} onClick={() => setAt(i)} style={{ flexGrow: x.sec }} className={`h-12 basis-0 cursor-pointer text-[16px] font-medium transition-colors ${i === at ? "bg-brand-600 text-white" : "bg-paper hover:bg-brand-100"}`}>
            {bn(i + 1)}
          </button>
        ))}
      </div>
      <div className="mt-4 min-h-[104px]" aria-live="polite">
        <p className="text-[18px] font-medium">{s.name} <span className="font-normal text-slate-600">({bn(from)} থেকে {bn(from + s.sec)} সেকেন্ড)</span></p>
        <p className="mt-1.5 text-[17px] leading-normal">{s.how}</p>
      </div>
    </Try>
  );
}

// ---------- Cutting by the words ----------

const WORDS: { w: string; s: number; waste?: boolean }[] = [
  { w: "আজকে", s: 0.6 }, { w: "উম", s: 0.9, waste: true }, { w: "আজকে", s: 0.6, waste: true }, { w: "দেখাব", s: 0.7 }, { w: "মানে", s: 0.7, waste: true }, { w: "কীভাবে", s: 0.7 },
  { w: "পাঁচ মিনিটে", s: 1 }, { w: "আহ", s: 1.1, waste: true }, { w: "ভালো এক কাপ চা", s: 1.3 }, { w: "বানাবেন।", s: 0.7 },
];
const TOTAL = WORDS.reduce((a, x) => a + x.s, 0);

export function CutByWords() {
  const [cut, setCut] = useState<number[]>([]);
  const [tall, setTall] = useState(false);
  const [caption, setCaption] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const kept = WORDS.flatMap((_, i) => (cut.includes(i) ? [] : [i]));
  const left = kept.reduce((a, i) => a + WORDS[i].s, 0);
  const clean = WORDS.every((x, i) => !x.waste || cut.includes(i));

  useEffect(() => {
    if (now === null) return;
    const id = setTimeout(() => setNow(WORDS.findIndex((_, i) => i > now && !cut.includes(i)) === -1 ? null : WORDS.findIndex((_, i) => i > now && !cut.includes(i))), WORDS[now].s * 1000);
    return () => clearTimeout(id);
  }, [now, cut]);

  const change = (next: number[]) => { setNow(null); setCut(next); };
  return (
    <Try title="শব্দ কাটুন, ভিডিও নিজে থেকেই কাটবে" note="বোঝানোর জন্য বানানো ছোট একটা এডিটর। এখানে শব্দ নেই।">
      <div className="grid h-[230px] place-items-center bg-ink tb:h-[270px]">
        <div className={`relative h-full max-w-full overflow-hidden transition-[aspect-ratio] duration-500 ${tall ? "aspect-[9/16]" : "aspect-video max-tb:h-auto max-tb:w-full"}`}>
          <Scene light="noon" near={now !== null && now >= 6} line={false} label="ভিডিওর ছবি" className="h-full w-full" />
          {caption ? <p className={`absolute inset-x-1 bg-ink/80 px-2 py-1 text-center font-medium text-white ${tall ? "bottom-10 text-[15px]" : "bottom-2 text-[18px]"}`}>{now === null ? "ক্যাপশন এখানে বসবে" : WORDS[now].w}</p> : null}
        </div>
      </div>
      <div className="mt-2 flex h-9 bg-paper" aria-hidden="true">
        {WORDS.map((x, i) => (
          <span key={i} className={`border-white transition-[width] duration-500 ${cut.includes(i) ? "border-r-0" : "border-r-2"} ${i === now ? "bg-slate-950" : x.waste ? "bg-amber-500" : "bg-brand-600"}`} style={{ width: cut.includes(i) ? 0 : `${(x.s / TOTAL) * 100}%` }} />
        ))}
      </div>
      <p className="mt-2 flex justify-between text-[16px]" aria-live="polite">
        <span><b className="font-medium">{bn(left)} সেকেন্ড</b>{cut.length > 0 ? ` (ছিল ${bn(TOTAL)})` : ""}</span>
        {clean ? <span className="font-medium text-emerald-800">বাড়তি কথা নেই</span> : null}
      </p>
      <p className="mt-4 text-[16px] font-medium text-slate-600">যে শব্দ চান না, সেটায় চাপ দিন</p>
      <div className="mt-1 flex flex-wrap gap-x-1 gap-y-0">
        {WORDS.map((x, i) => {
          const off = cut.includes(i);
          return (
            <button key={i} type="button" aria-pressed={off} aria-label={`${x.w}${off ? ", কাটা হয়েছে" : ""}`} onClick={() => change(off ? cut.filter((k) => k !== i) : [...cut, i])} className={`min-h-11 min-w-11 cursor-pointer px-1.5 text-[19px] transition-colors hover:bg-brand-50 ${off ? "text-slate-500 line-through decoration-2" : x.waste ? "underline decoration-amber-500 decoration-2 underline-offset-4" : ""}`}>
              {x.w}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={clean} onClick={() => change(WORDS.flatMap((x, i) => (x.waste ? [i] : [])))} className={primary}>বাড়তি কথা এআই বাদ দিক</button>
        <button type="button" disabled={kept.length === 0} onClick={() => setNow(now === null ? kept[0] : null)} className={chip(now !== null)}>{now === null ? "চালান" : "থামান"}</button>
        <button type="button" aria-pressed={caption} onClick={() => setCaption(!caption)} className={chip(caption)}>ক্যাপশন</button>
        <button type="button" aria-pressed={tall} onClick={() => setTall(!tall)} className={chip(tall)}>রিলসের মাপ</button>
        {cut.length > 0 ? <button type="button" onClick={() => change([])} className={quiet}>আগের মতো</button> : null}
      </div>
    </Try>
  );
}
