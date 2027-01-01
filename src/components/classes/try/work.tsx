"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { bn, chip, Pick, primary, quiet, Row, Try } from "./kit";

// ---------- Writing ----------

const LETTERS = {
  boss: {
    short: "স্যার, ওয়েবসাইটের কাজটা বৃহস্পতিবারের বদলে রবিবার শেষ হবে। ছবিগুলো আজ হাতে পেয়েছি।",
    long: "স্যার, ওয়েবসাইটের কাজটা বৃহস্পতিবারের বদলে রবিবার শেষ হবে। পণ্যের ছবিগুলো আজ হাতে পেয়েছি, তাই দুই দিন বেশি লাগছে। বাকি পাতাগুলো তৈরি আছে, চাইলে আজই দেখাতে পারি। রবিবার দুপুর ১২টায় পুরোটা জমা দেব।",
  },
  client: {
    short: "আপনার ওয়েবসাইটটা রবিবার দুপুরে হাতে পাবেন। দেরির জন্য দুঃখিত।",
    long: "আপনার ওয়েবসাইটের সব পাতা তৈরি, শুধু পণ্যের ছবি বসানো বাকি। ছবিগুলো আজ পেয়েছি, তাই বৃহস্পতিবারের বদলে রবিবার দুপুরে সাইটটা হাতে পাবেন। দেরির জন্য দুঃখিত। এর মধ্যে তৈরি পাতাগুলো দেখে মতামত দিতে পারেন, লিংক সাথে দিলাম।",
  },
  team: {
    short: "ছবি আজকে এলো, তাই জমা রবিবার। শনিবারের মধ্যে ছবিগুলো বসিয়ে দিও।",
    long: "ছবি আজকে এলো, তাই জমা বৃহস্পতিবার না, রবিবার দুপুর ১২টা। তুমি শনিবারের মধ্যে ছবিগুলো বসিয়ে দিও, আমি রবিবার সকালে ফোনে একবার দেখে নেব। কোনো ছবি ঝাপসা লাগলে আজই জানিও।",
  },
};

export function Voices() {
  const [who, setWho] = useState<keyof typeof LETTERS>("boss");
  const [size, setSize] = useState<"short" | "long">("short");
  return (
    <Try title="একই খবর, তিনজনকে তিনভাবে" note="খবরটা একটাই: কাজটা বৃহস্পতিবার না, রবিবার শেষ হবে।">
      <div className="space-y-2">
        <Pick label="কাকে লিখছেন" value={who} onPick={setWho} options={[["boss", "বসকে"], ["client", "ক্লায়েন্টকে"], ["team", "সহকর্মীকে"]]} />
        <Pick label="কতটা" value={size} onPick={setSize} options={[["short", "ছোট করে"], ["long", "খুলে বলে"]]} />
      </div>
      <p key={who + size} aria-live="polite" className="lift-in mt-5 min-h-[230px] border-l-4 border-brand-600 bg-paper p-5 text-[19px] leading-relaxed tb:min-h-[190px]">{LETTERS[who][size]}</p>
      <p className="mt-4 text-[17px] leading-normal">
        <b className="font-medium">যা বদলাল: </b>
        {{ boss: "বস আগে জানতে চান, কবে শেষ হবে। কারণটা পরে।", client: "ক্লায়েন্টের কাছে জরুরি, তিনি কী পাবেন আর কবে পাবেন।", team: "সহকর্মীর জানা দরকার, তাঁকে কী করতে হবে।" }[who]}
      </p>
    </Try>
  );
}

// ---------- Research ----------

const PARTS = [
  { q: "কারা আসবেন?", where: "এলাকার কলেজ, অফিস আর বাসার হিসাব", ai: "জরিপের দশটা প্রশ্ন বানিয়ে দেবে, উত্তরগুলো গুছিয়ে দেবে", me: "২০ জন মানুষকে নিজে জিজ্ঞেস করবেন" },
  { q: "আশেপাশে আর কে আছে?", where: "Google Maps, দোকানগুলোর ফেসবুক পেজ", ai: "দাম, রিভিউ আর খোলা থাকার সময় এক টেবিলে আনবে", me: "দুটো দোকানে গিয়ে এক ঘণ্টা বসে দেখবেন" },
  { q: "খরচ কত পড়বে?", where: "দোকান ভাড়া, মেশিনের দাম, বেতন", ai: "খরচের তালিকা আর মাসের হিসাবের শিট বানাবে", me: "আসল ভাড়া আর দাম ফোন করে জেনে বসাবেন" },
  { q: "কাগজপত্র কী লাগবে?", where: "সিটি করপোরেশন আর সরকারি ওয়েবসাইট", ai: "কী কী কাগজ লাগতে পারে তার খসড়া তালিকা দেবে", me: "তালিকাটা অফিসের ওয়েবসাইটে মিলিয়ে নেবেন" },
];

export function BreakDown() {
  const [at, setAt] = useState<number | null>(null);
  const [seen, setSeen] = useState<number[]>([]);
  const p = at === null ? null : PARTS[at];
  return (
    <Try title="বড় প্রশ্নটা ভেঙে দেখুন">
      <p className="bg-slate-950 px-5 py-4 text-[19px] font-medium leading-snug text-white">রংপুরে একটা কফি শপ দিলে চলবে?</p>
      <div className="grid grid-cols-2 gap-x-2 tb:grid-cols-4" role="group" aria-label="ছোট প্রশ্নগুলো">
        {PARTS.map((x, i) => (
          <div key={x.q} className={`flex flex-col ${i > 1 ? "max-tb:mt-2" : ""}`}>
            <span aria-hidden="true" className={`mx-auto h-5 w-0.5 bg-slate-950 ${i > 1 ? "max-tb:hidden" : ""}`} />
            <button type="button" aria-pressed={i === at} onClick={() => { setAt(i); setSeen((s) => (s.includes(i) ? s : [...s, i])); }} className={`${chip(i === at)} flex flex-1 items-start justify-between gap-2`}>
              {x.q}
              {seen.includes(i) ? <Icon name="check" className="mt-1 h-4 w-4" /> : null}
            </button>
          </div>
        ))}
      </div>
      <div className="min-h-[270px] pt-5 tb:min-h-[210px]" aria-live="polite">
        {p ? (
          <dl key={at} className="lift-in divide-y divide-slate-200 text-[17px] leading-snug">
            {[["খুঁজবেন", p.where], ["এআই করবে", p.ai], ["আপনি করবেন", p.me]].map(([k, v]) => (
              <div key={k} className="py-3 tb:grid tb:grid-cols-[8rem_1fr]">
                <dt className="font-medium text-brand-700">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-[17px]">যেকোনো ছোট প্রশ্নে চাপ দিন।</p>
        )}
      </div>
      <p className="text-[17px] font-medium">
        {seen.length === PARTS.length ? "চারটার উত্তর পেলে বড় প্রশ্নটার উত্তর আপনি নিজেই দিতে পারবেন।" : `${bn(PARTS.length)}টার মধ্যে ${bn(seen.length)}টা দেখেছেন`}
      </p>
    </Try>
  );
}

// ---------- Checking ----------

const CLAIMS: { text: string; ok: boolean; why: string }[] = [
  { text: "পদ্মা সেতু উদ্বোধন হয় ২০২২ সালের ২৫ জুন।", ok: true, why: "ঠিক আছে। তারিখটা খবরেই পাওয়া যায়।" },
  { text: "মূল সেতুটা ৬.১৫ কিলোমিটার লম্বা।", ok: true, why: "ঠিক আছে।" },
  { text: "এটা পৃথিবীর সবচেয়ে লম্বা সেতু।", ok: false, why: "ভুল। এর চেয়ে অনেক লম্বা সেতু আছে। “সবচেয়ে” লেখা দেখলেই মিলিয়ে দেখবেন।" },
  { text: "ওপরে গাড়ি চলে, নিচে ট্রেন।", ok: true, why: "ঠিক আছে।" },
  { text: "সেতুটা রাজশাহী আর পাবনাকে জুড়েছে।", ok: false, why: "ভুল। সেতুর এক পাশে মুন্সীগঞ্জ, আরেক পাশে শরীয়তপুর।" },
  { text: "ঢাকা ব্রিজ জার্নালের এক গবেষণা বলছে, সেতুটা ৩০০ বছর টিকবে।", ok: false, why: "বানানো। এই নামের জার্নালটা আমরাই বানিয়ে বসিয়েছি। সূত্রের নাম থাকলেই সূত্র আছে, এমন না।" },
];

export function SpotErrors() {
  const [picked, setPicked] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const wrong = CLAIMS.filter((c) => !c.ok).length;
  const hit = picked.filter((i) => !CLAIMS[i].ok).length;
  const extra = picked.length - hit;
  return (
    <Try title="এই উত্তরে তিনটা গোলমাল আছে। ধরতে পারেন?">
      <p className="text-[17px]">যে বাক্যে সন্দেহ হয়, সেটায় চাপ দিন।</p>
      <ul className="mt-4 space-y-2">
        {CLAIMS.map((c, i) => {
          const on = picked.includes(i);
          return (
            <li key={c.text}>
              <button
                type="button"
                aria-pressed={on}
                disabled={done}
                onClick={() => setPicked(on ? picked.filter((x) => x !== i) : [...picked, i])}
                className={`flex min-h-12 w-full cursor-pointer items-start gap-3 px-4 py-3 text-left text-[17px] leading-snug transition-colors disabled:cursor-default ${on ? "bg-brand-100 shadow-[inset_4px_0_0_#0d6adc]" : "bg-paper enabled:hover:bg-brand-50"}`}
              >
                <span className="min-w-0 flex-1">
                  {c.text}
                  {done ? <span className={`mt-1 block text-[16px] font-medium ${c.ok ? "text-emerald-800" : "text-red-700"}`}>{c.why}</span> : null}
                </span>
                {done ? <Icon name={c.ok ? "check" : "close"} className={`mt-1 h-4 w-4 ${c.ok ? "text-emerald-800" : "text-red-700"}`} /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2" aria-live="polite">
        {done ? (
          <>
            <p className="text-[18px] font-medium">
              {bn(wrong)}টার মধ্যে {bn(hit)}টা ধরেছেন।{extra > 0 ? ` ঠিক কথাকেও সন্দেহ করেছেন ${bn(extra)}টা।` : ""}
            </p>
            <button type="button" onClick={() => { setDone(false); setPicked([]); }} className={quiet}>আবার করুন</button>
          </>
        ) : (
          <button type="button" disabled={picked.length === 0} onClick={() => setDone(true)} className={primary}>মিলিয়ে দেখুন</button>
        )}
      </div>
    </Try>
  );
}

// ---------- Data ----------

const MONTHS = ["জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
/** For a phone, where the full names run into each other. */
const SHORT = ["জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
const SALES = [182, 174, 191, 205, 238, 264];
const ITEMS: [string, number][] = [["চা", 412], ["বিস্কুট", 318], ["ডিম", 276], ["কলা", 148], ["কেক", 100]];
const DAYS: [string, number][] = [["শনি", 41], ["রবি", 38], ["সোম", 37], ["মঙ্গল", 39], ["বুধ", 40], ["বৃহঃ", 52], ["শুক্র", 46]];

function SalesLine() {
  const [at, setAt] = useState(5);
  const x = (i: number) => 30 + i * 108;
  const y = (v: number) => 210 - (v / 300) * 180;
  return (
    <>
      <svg viewBox="0 0 600 250" className="w-full" role="img" aria-label={MONTHS.map((m, i) => `${m} ${bn(SALES[i])} হাজার টাকা`).join(", ")}>
        {[0, 100, 200, 300].map((v) => <line key={v} x1="0" x2="600" y1={y(v)} y2={y(v)} className="stroke-slate-200" />)}
        <polyline points={SALES.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" strokeWidth="3" className="stroke-brand-600" />
        <line x1={x(at)} x2={x(at)} y1={y(300)} y2={y(0)} className="stroke-slate-400" />
        {SALES.map((v, i) => <circle key={MONTHS[i]} cx={x(i)} cy={y(v)} r={i === at ? 9 : 6} strokeWidth="3" className="fill-brand-600 stroke-white" />)}
        <text x={Math.min(525, Math.max(75, x(at)))} y={y(SALES[at]) - 20} textAnchor="middle" className="fill-slate-950 text-[30px] tb:text-[22px] font-medium">{bn(SALES[at])} হাজার</text>
        {SALES.map((_, i) => <rect key={i} x={x(i) - 54} y="0" width="108" height="250" fill="transparent" onPointerEnter={() => setAt(i)} onClick={() => setAt(i)} />)}
      </svg>
      <div className="-mt-3 grid grid-cols-6 text-center">
        {MONTHS.map((m, i) => <button key={m} type="button" aria-label={m} aria-pressed={i === at} onClick={() => setAt(i)} className={`min-h-11 cursor-pointer text-[13px] tb:text-[15px] ${i === at ? "font-medium text-brand-700" : "text-slate-600"}`}><span className="tb:hidden">{SHORT[i]}</span><span className="max-tb:hidden">{m}</span></button>)}
      </div>
    </>
  );
}

function Weekdays() {
  const [cut, setCut] = useState(true);
  const from = cut ? 35 : 0;
  return (
    <>
      <div className="flex h-[200px] items-end gap-2 border-b border-slate-400">
        {DAYS.map(([d, v]) => (
          <div key={d} className="flex h-full flex-1 flex-col justify-end text-center text-[15px]">
            {bn(v)}
            <div className="mx-auto mt-1 w-full max-w-11 bg-brand-600 transition-[height] duration-500" style={{ height: `${((v - from) / (54 - from)) * 82}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2 text-center text-[14px] tb:text-[15px]" aria-hidden="true">{DAYS.map(([d]) => <span key={d} className="flex-1">{d}</span>)}</div>
      <div className="mt-4"><Pick label="গ্রাফের শুরু" value={cut ? "cut" : "zero"} onPick={(v) => setCut(v === "cut")} options={[["cut", "৩৫ থেকে শুরু"], ["zero", "০ থেকে শুরু"]]} /></div>
    </>
  );
}

const QUESTIONS = {
  trend: { say: "বিক্রি বাড়ছে।", how: "সময়ের সাথে কী বদলায় দেখতে চাইলে লাইন গ্রাফ। যেকোনো মাসে চাপ দিন।" },
  best: { say: "চা সবচেয়ে বেশি চলে।", how: "কোনটা বড় কোনটা ছোট দেখতে চাইলে বার গ্রাফ, বড় থেকে ছোট সাজানো।" },
  trick: { say: "বৃহস্পতিবার কি সত্যিই এত বেশি?", how: "গ্রাফ ০ থেকে শুরু না হলে ছোট পার্থক্যও বিশাল লাগে। দুটোতেই চাপ দিয়ে দেখুন।" },
};

export function AskData() {
  const [q, setQ] = useState<keyof typeof QUESTIONS>("trend");
  return (
    <Try title="একটা চায়ের দোকানের হিসাবকে প্রশ্ন করুন" note="দোকান আর সংখ্যাগুলো বোঝানোর জন্য বানানো।">
      <Pick label="প্রশ্ন" value={q} onPick={setQ} options={[["trend", "বিক্রি বাড়ছে, না কমছে?"], ["best", "কোনটা বেশি চলে?"], ["trick", "গ্রাফ কি ঠকাচ্ছে?"]]} />
      <p className="mt-5 text-[20px] font-medium" aria-live="polite">{QUESTIONS[q].say}</p>
      <div className="mt-3 min-h-[250px] tb:min-h-[300px]">
        {q === "trend" ? <SalesLine /> : q === "trick" ? <Weekdays /> : <ul className="space-y-3 pt-2">{ITEMS.map(([k, v], i) => <Row key={k} label={k} shown={`${bn(v)} হাজার টাকা`} share={v / 450} strong={i === 0} />)}</ul>}
      </div>
      <p className="mt-4 text-[17px] leading-normal">{QUESTIONS[q].how}</p>
    </Try>
  );
}

// ---------- Office ----------

const TALK = [["রিনা", "নতুন ব্রোশিওরটা কবে পাব?"], ["সজল", "লেখা হয়ে গেছে। ছবি বাকি। বুধবারের মধ্যে দিয়ে দেব।"], ["রিনা", "বাজেট ৪০ হাজারের বেশি যেন না যায়।"], ["তানিয়া", "ছাপাখানার সাথে আমি কাল কথা বলব।"]];

export function MeetingTo() {
  const [as, setAs] = useState<"list" | "mail" | "slide">("list");
  return (
    <Try title="মিটিংয়ের কথা থেকে কী চান, বেছে নিন" note="মিটিংটা বানানো।">
      <ul className="space-y-1.5 bg-paper p-4 text-[16px] leading-snug">
        {TALK.map(([who, said]) => <li key={said}><b className="font-medium">{who}:</b> {said}</li>)}
      </ul>
      <div className="mt-4"><Pick label="কী বানাবেন" value={as} onPick={setAs} options={[["list", "কাজের তালিকা"], ["mail", "ইমেইল"], ["slide", "স্লাইড"]]} /></div>
      <div key={as} aria-live="polite" className="lift-in mt-4 min-h-[250px]">
        {as === "list" ? (
          <table className="w-full text-left text-[17px] leading-snug">
            <thead><tr className="border-b-2 border-slate-950 text-[15px]"><th className="py-2 pr-3 font-medium">কাজ</th><th className="py-2 pr-3 font-medium">কে</th><th className="py-2 font-medium">কবে</th></tr></thead>
            <tbody>
              {[["ব্রোশিওরের ছবি দেওয়া", "সজল", "বুধবার"], ["ছাপাখানার সাথে কথা বলা", "তানিয়া", "কাল"], ["ছাপানোর খরচ জানা", "কেউ নেননি", "ঠিক হয়নি"]].map((r, i) => (
                <tr key={r[0]} className={`border-b border-slate-200 ${i === 2 ? "bg-amber-50" : ""}`}>{r.map((c) => <td key={c} className="py-3 pr-3">{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        ) : as === "mail" ? (
          <p className="whitespace-pre-line border-l-4 border-brand-600 pl-4 text-[18px] leading-relaxed">{"সবাইকে ধন্যবাদ।\nব্রোশিওরের ছবি বুধবারের মধ্যে দেবেন সজল। তানিয়া কাল ছাপাখানার সাথে কথা বলবেন। খরচ ৪০ হাজার টাকার মধ্যে রাখতে হবে।\nএকটা কাজ বাকি: ছাপাখানার দামটা কে জেনে জানাবেন?"}</p>
        ) : (
          <div className="flex aspect-video max-w-[460px] flex-col justify-between bg-brand-600 p-5 text-white tb:p-7">
            <p className="text-[24px] font-medium leading-tight tb:text-[32px]">ব্রোশিওর তৈরি হবে এই সপ্তাহেই</p>
            <ul className="space-y-1 text-[16px] tb:text-[18px]"><li>লেখা শেষ, ছবি বুধবার</li><li>ছাপাখানার সাথে কথা কাল</li><li>বাজেট ৪০ হাজার টাকা</li></ul>
          </div>
        )}
      </div>
      {as === "list" ? <p className="mt-3 text-[17px] leading-normal">হলুদ ঘরটা দেখুন। কাজটার কথা কেউ বলেননি, কিন্তু বাজেট ঠিক রাখতে ওটা লাগবে। এআইকে জিজ্ঞেস করলে এমন ফাঁকও বেরিয়ে আসে।</p> : null}
    </Try>
  );
}
