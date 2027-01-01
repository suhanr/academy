"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipFile } from "@/content/clips";
import { MOTION, RAW_WORDS } from "@/content/clips/motion";
import { bn, primary, quiet, Try } from "./kit";

// ---------- A film the visitor controls ----------

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** On a phone the buttons can be below the film: bring it back into view, if it has left. */
const show = (el: Element | null) => el?.scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" });

/**
 * A silent film with a play button. It starts when it comes on screen, unless the visitor asked for less
 * motion or has paused it. `onTime` runs on every frame while it plays; what it returns is where to jump to.
 */
function useFilm(onTime: (t: number) => number | null) {
  const ref = useRef<HTMLVideoElement>(null);
  const held = useRef(false);
  const tell = useRef(onTime);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { tell.current = onTime; }, [onTime]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const see = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) el.pause();
      else if (!held.current && !still()) el.play().catch(() => undefined);
    }, { threshold: 0.3 });
    see.observe(el);
    return () => see.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const step = () => {
      const el = ref.current;
      if (el && !el.seeking) { const to = tell.current(el.currentTime); if (to !== null) el.currentTime = to; }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  const toggle = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    held.current = !el.paused;
    if (el.paused) el.play().catch(() => undefined); else el.pause();
  }, []);
  /** Goes to a second and plays from there. With less motion it shows that one picture instead. */
  const seek = useCallback((t: number, picture = t) => {
    const el = ref.current;
    if (!el) return;
    show(el);
    if (still() && el.paused) { el.preload = "auto"; el.currentTime = picture; return; }
    held.current = false;
    el.currentTime = t;
    el.play().catch(() => undefined);
  }, []);
  return { ref, playing, setPlaying, toggle, seek };
}

function Film({ film, file, label, className = "" }: { film: ReturnType<typeof useFilm>; file: ClipFile; label: string; className?: string }) {
  const { ref, playing, setPlaying, toggle } = film;
  return (
    <div className={`relative ${className}`}>
      <video ref={ref} src={file.video} poster={file.poster} role="img" aria-label={label} muted loop playsInline disablePictureInPicture preload="none" tabIndex={-1} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onClick={toggle} className="block h-full w-full cursor-pointer object-contain scroll-mt-28" />
      <button type="button" onClick={toggle} aria-label={playing ? "ভিডিও থামান" : "ভিডিও চালান"} className={`absolute grid cursor-pointer place-items-center text-white transition-colors ${playing ? "right-2 top-2 h-11 w-11 bg-ink/60 hover:bg-ink" : "left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 bg-brand-600 hover:bg-brand-700"}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={playing ? "h-5 w-5" : "h-8 w-8"} fill="currentColor">{playing ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" /> : <path d="M7 4v16l13-8z" />}</svg>
      </button>
    </div>
  );
}

// ---------- A video, shot by shot ----------

const SHOTS: { from: number; name: string; say: string; how: string }[] = [
  { from: 0, name: "প্রশ্ন", say: "খাঁটি মধু? নাকি চিনির সিরা?", how: "ফোনে তোলা ছবি, ওপরে বড় লেখা। যে প্রশ্নটা ক্রেতার মাথায় আগে থেকেই ঘুরছে, সেটা দিয়েই শুরু।" },
  { from: 2.9, name: "কোথা থেকে আসে", say: "সুন্দরবন। যেখানে মৌমাছি, সেখানেই শুরু।", how: "ক্যামেরা নিয়ে বনে যাওয়ার বাজেট নেই? এই দৃশ্যটা এআইকে দিয়ে আঁকিয়ে নড়াচড়া করানো।" },
  { from: 6, name: "জিনিসটা কেমন", say: "ঘন, ধীর। টানলে সুতা হয়, ছাড়লে গড়ায়।", how: "মোশন গ্রাফিক্স। কী কী দেখতে চান সেটা লিখে দেবেন, কোড লিখবে এআই।" },
  { from: 9, name: "বিশ্বাস করবে কেন", say: "ছাঁকা, হাতে ভরা, সিল করা।", how: "নিজের প্রোডাক্টের আসল ছবি। এখানে এআইয়ের বানানো ছবি দিলে ক্রেতাকে ঠকানো হয়।" },
  { from: 12, name: "এখন কী করবে", say: "বনমধু। বন থেকে আপনার টেবিলে।", how: "নাম আর একটা মাত্র কাজ: অর্ডার দিন। তিনটা কাজ বললে মানুষ একটাও করে না।" },
];
const STORY_END = 15;

export function Storyboard() {
  const [at, setAt] = useState(0);
  const bar = useRef<HTMLSpanElement>(null);
  const film = useFilm((t) => {
    setAt(Math.max(0, SHOTS.findLastIndex((x) => t >= x.from - 0.02)));
    if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, t / STORY_END)})`;
    return null;
  });
  const go = (i: number) => { setAt(i); film.seek(SHOTS[i].from, SHOTS[i].from + 2.2); };
  const s = SHOTS[at];
  return (
    <Try title="১৫ সেকেন্ডের একটা বিজ্ঞাপন, পাঁচটা শটে" note="নমুনা ভিডিও, ব্র্যান্ডটা কাল্পনিক। পুরোটাই কোড দিয়ে বানানো, শব্দ নেই।">
      <Film film={film} file={MOTION.story} label="ছোট একটা মধুর ব্র্যান্ডের বিজ্ঞাপন, মোশন গ্রাফিক্স" className="aspect-video bg-ink" />
      <div aria-hidden="true" className="h-1.5 bg-slate-200"><span ref={bar} style={{ transform: "scaleX(0)" }} className="block h-full origin-left bg-brand-600" /></div>
      <p className="mt-4 text-[16px] font-medium text-slate-600">একটা শটে চাপ দিন, ভিডিও সেখানে চলে যাবে</p>
      <div className="mt-2 grid grid-cols-5 gap-1" role="group" aria-label="শটগুলো">
        {SHOTS.map((x, i) => (
          <button key={x.name} type="button" aria-pressed={i === at} aria-label={`শট ${bn(i + 1)}: ${x.name}`} onClick={() => go(i)} className={`min-h-12 cursor-pointer px-2 py-2 text-[16px] font-medium leading-snug transition-colors tb:text-left ${i === at ? "bg-brand-600 text-white" : "bg-paper hover:bg-brand-100"}`}>
            {bn(i + 1)}<span className="hidden tb:inline">. {x.name}</span>
          </button>
        ))}
      </div>
      <dl className="mt-4 min-h-[180px] space-y-3 text-[17px] leading-normal tb:min-h-[140px]">
        <div><dt className="text-[15px] text-slate-600">স্ক্রিপ্টে যা লেখা</dt><dd className="text-[19px] font-medium">“{s.say}”</dd></div>
        <div><dt className="text-[15px] text-slate-600">যেভাবে বানাবেন</dt><dd>{s.how}</dd></div>
      </dl>
    </Try>
  );
}

// ---------- The same talk, before and after ----------

const STARTS = RAW_WORDS.map((_, i) => RAW_WORDS.slice(0, i).reduce((a, x) => a + x.s, 0));
const TOTAL = RAW_WORDS.reduce((a, x) => a + x.s, 0);

/** What was done at each moment of the edited film. */
const EDITS: [from: number, what: string][] = [
  [0, "শুরুর সব উম আর মানে বাদ। প্রথম কথাতেই আসল কথা।"],
  [0.95, "মুখের কাছে জুম। জরুরি শব্দটা লাল বাক্সে।"],
  [2.7, "মুখের বদলে গ্রাফিক্স। বেতন কোথায় যায়, চোখেই দেখা যাচ্ছে।"],
  [5.7, "আবার মুখে ফেরা, যেন সামনে বসে বলছে।"],
  [6.5, "মুখে “উল্টোটা” বললে লেখাও উল্টে যায়।"],
  [8.3, "শেষে এক লাইনে পুরো কথাটা।"],
];

export function CutByWords() {
  const [view, setView] = useState<"raw" | "cut" | "reel">("raw");
  const tabs = useRef<HTMLDivElement>(null);
  return (
    <Try title="একই কথা, এডিটের আগে আর পরে" note="নমুনা ভিডিও, মানুষটা আঁকা। শব্দ নেই, লেখা পড়ে দেখুন।">
      <div ref={tabs} className="grid scroll-mt-28 grid-cols-3 gap-1" role="group" aria-label="কোন ভিডিও দেখবেন">
        {([["raw", "আগে"], ["cut", "পরে"], ["reel", "রিলসে"]] as const).map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)} className={`min-h-12 cursor-pointer text-[17px] font-medium transition-colors ${v === view ? "bg-brand-600 text-white" : "bg-paper hover:bg-brand-100"}`}>{text}</button>
        ))}
      </div>
      {view === "raw" ? <RawTalk onDone={() => { setView("cut"); show(tabs.current); }} /> : <EditedTalk key={view} file={MOTION[view]} tall={view === "reel"} />}
    </Try>
  );
}

function RawTalk({ onDone }: { onDone: () => void }) {
  const [cut, setCut] = useState<number[]>([]);
  const [now, setNow] = useState(-1);
  const kept = RAW_WORDS.flatMap((_, i) => (cut.includes(i) ? [] : [i]));
  const left = kept.reduce((a, i) => a + RAW_WORDS[i].s, 0);
  const clean = RAW_WORDS.every((x, i) => !x.waste || cut.includes(i));
  // A cut word is skipped: the film jumps to the next one that is kept, or back to the first.
  const film = useFilm((t) => {
    const i = Math.max(0, STARTS.findLastIndex((s) => t >= s - 0.001));
    setNow(i);
    if (!cut.includes(i) || kept.length === 0) return null;
    return STARTS[kept.find((k) => k > i) ?? kept[0]] + 0.01;
  });
  const flip = (i: number) => setCut(cut.includes(i) ? cut.filter((k) => k !== i) : [...cut, i]);
  return (
    <>
      <Film film={film} file={MOTION.raw} label="ফোনে তোলা কাঁচা ভিডিও: অন্ধকার ঘরে একজন কথা বলছেন, মাঝে মাঝে আটকে যাচ্ছেন" className="mt-1 aspect-video bg-ink" />
      <div className="flex h-9 bg-paper" aria-hidden="true">
        {RAW_WORDS.map((x, i) => (
          <span key={i} className={`border-white transition-[width] duration-500 ${cut.includes(i) ? "border-r-0" : "border-r-2"} ${i === now ? "bg-slate-950" : x.waste ? "bg-amber-500" : "bg-brand-600"}`} style={{ width: cut.includes(i) ? 0 : `${(x.s / TOTAL) * 100}%` }} />
        ))}
      </div>
      <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-[16px]" aria-live="polite">
        <span><b className="font-medium">{bn(left)} সেকেন্ড</b>{cut.length > 0 ? ` (ছিল ${bn(TOTAL)})` : ""}</span>
        {clean ? <span className="font-medium text-emerald-800">বাড়তি কথা নেই</span> : null}
      </p>
      <p className="mt-4 text-[16px] font-medium text-slate-600">যে কথা চান না, চাপ দিন। ভিডিও থেকেও ওটুকু কেটে যাবে।</p>
      <div className="mt-1 flex flex-wrap gap-x-1">
        {RAW_WORDS.map((x, i) => {
          const off = cut.includes(i);
          return (
            <button key={i} type="button" aria-pressed={off} disabled={!off && kept.length === 1} aria-label={`${x.w}${off ? ", কাটা হয়েছে" : ""}`} onClick={() => flip(i)} className={`min-h-11 min-w-11 cursor-pointer px-1.5 text-[19px] transition-colors hover:bg-brand-50 ${off ? "text-slate-500 line-through decoration-2" : x.waste ? "underline decoration-amber-500 decoration-2 underline-offset-4" : ""} ${i === now && !off ? "bg-brand-100" : ""}`}>
              {x.w}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {clean
          ? <button type="button" onClick={onDone} className={primary}>এবার ক্যাপশন আর গ্রাফিক্সসহ দেখুন</button>
          : <button type="button" onClick={() => { setCut([...new Set([...cut, ...RAW_WORDS.flatMap((x, i) => (x.waste ? [i] : []))])]); film.seek(STARTS[4]); }} className={primary}>বাড়তি কথা এআই বাদ দিক</button>}
        {cut.length > 0 ? <button type="button" onClick={() => setCut([])} className={quiet}>আগের মতো</button> : null}
      </div>
    </>
  );
}

function EditedTalk({ file, tall }: { file: ClipFile; tall: boolean }) {
  const [at, setAt] = useState(0);
  const film = useFilm((t) => { setAt(Math.max(0, EDITS.findLastIndex(([from]) => t >= from - 0.02))); return null; });
  return (
    <>
      <div className="mt-1 bg-ink">
        <Film film={film} file={file} label={tall ? "একই ভিডিও ফোনের লম্বা মাপে, লেখাগুলো নতুন করে সাজানো" : "এডিট করা ভিডিও: বড় ক্যাপশন, জুম আর গ্রাফিক্সসহ"} className={tall ? "mx-auto aspect-[9/16] h-[460px] max-w-full" : "aspect-video"} />
      </div>
      <p className="mt-4 text-[16px] font-medium text-slate-600">{tall ? "দুই পাশ কেটে দেওয়া না, লেখা আর ছবি নতুন করে সাজানো" : "এই মুহূর্তে এডিটর যা করেছে"}</p>
      <p className="mt-1 min-h-[78px] text-[19px] leading-normal tb:min-h-[56px]">{EDITS[at][1]}</p>
      <div className="mt-2 grid grid-cols-6 gap-1" role="group" aria-label="এডিটের ধাপ">
        {EDITS.map(([from, what], i) => (
          <button key={from} type="button" aria-pressed={i === at} aria-label={`${bn(i + 1)}: ${what}`} onClick={() => { setAt(i); film.seek(from, from + 0.75); }} className={`min-h-11 cursor-pointer text-[16px] font-medium transition-colors ${i === at ? "bg-brand-600 text-white" : "bg-paper hover:bg-brand-100"}`}>{bn(i + 1)}</button>
        ))}
      </div>
    </>
  );
}
