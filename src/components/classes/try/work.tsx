"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { bn, chip, Pick, primary, quiet, Row, Try } from "./kit";

// ---------- Writing ----------

const LETTERS = {
  client: {
    short: "ভাই, গত মাসের অর্ডারের ১২,০০০ টাকা এখনো পাইনি। বৃহস্পতিবারের মধ্যে পাঠিয়ে দিলে খুব উপকার হয়।",
    long: "ভাই, আশা করি মাল ঠিকমতো পেয়েছেন। গত মাসের অর্ডারের ১২,০০০ টাকা এখনো বাকি আছে। বৃহস্পতিবার আমাকেও মহাজনকে টাকা দিতে হবে, তাই তার আগে পেলে খুব উপকার হয়। একবারে না পারলে কবে কত দিতে পারবেন, জানাবেন।",
  },
  office: {
    short: "ইনভয়েস ২১৪, ১২,০০০ টাকা, এখনো পাইনি। এই বৃহস্পতিবারের মধ্যে পাঠানো যাবে কি না, জানাবেন।",
    long: "ইনভয়েস ২১৪-এর ১২,০০০ টাকা এখনো পাইনি। টাকা দেওয়ার শেষ তারিখ ছিল ৩০ তারিখ। ইনভয়েস আর কাজ বুঝে নেওয়ার কাগজ আবার সাথে দিলাম। আর কোনো কাগজ লাগলে আজই বলুন, যাতে বৃহস্পতিবারের মধ্যে টাকাটা পাঠানো যায়।",
  },
  friend: {
    short: "দোস্ত, ওই ১২ হাজার টাকাটা এই সপ্তাহে দিতে পারবি? একটু দরকার পড়ে গেছে।",
    long: "দোস্ত, কেমন আছিস? ওই ১২ হাজার টাকাটা এই সপ্তাহে দিতে পারবি? মেয়ের স্কুলের ভর্তির টাকা দিতে হবে বৃহস্পতিবার। পুরোটা না পারলে অর্ধেক দে, বাকিটা সামনের মাসে দিস।",
  },
};

export function Voices() {
  const [who, setWho] = useState<keyof typeof LETTERS>("client");
  const [size, setSize] = useState<"short" | "long">("short");
  return (
    <Try title="পাওনা টাকা চাইবেন। তিনজনকে তিনভাবে" note="কথাটা একটাই: ১২,০০০ টাকা পাই, বৃহস্পতিবারের মধ্যে লাগবে।">
      <div className="space-y-2">
        <Pick label="কাকে লিখছেন" value={who} onPick={setWho} options={[["client", "কাস্টমারকে"], ["office", "কোম্পানির অ্যাকাউন্টসকে"], ["friend", "বন্ধুকে"]]} />
        <Pick label="কতটা" value={size} onPick={setSize} options={[["short", "ছোট করে"], ["long", "খুলে বলে"]]} />
      </div>
      <p key={who + size} aria-live="polite" className="lift-in mt-5 min-h-[230px] border-l-4 border-brand-600 bg-paper p-5 text-[19px] leading-relaxed tb:min-h-[190px]">{LETTERS[who][size]}</p>
      <p className="mt-4 text-[17px] leading-normal">
        <b className="font-medium">কী পাল্টাল: </b>
        {{ client: "কাস্টমারকে আবার লাগবে, তাই কথাটা নরম। কিন্তু টাকার অঙ্ক আর দিন পরিষ্কার।", office: "অ্যাকাউন্টস খোঁজে ইনভয়েস নম্বর, অঙ্ক আর তারিখ। গল্প না।", friend: "বন্ধুকে সহজ করে বলা যায়। তবু কত টাকা আর কবে, সেটা বলতেই হবে।" }[who]}
      </p>
    </Try>
  );
}

// ---------- Research ----------

const PARTS = [
  { q: "মাসে কত টাকা যাবে?", where: "ব্যাংকের সুদের হার, সার্ভিস চার্জ, রেজিস্ট্রির খরচ", ai: "কত বছরে কত কিস্তি আসে, টেবিল করে দেখাবে", me: "দুই তিনটা ব্যাংকে গিয়ে আসল হার জেনে আসবেন" },
  { q: "ভাড়া থাকলে কত বাঁচে?", where: "এখনকার ভাড়া, গত পাঁচ বছরে কত বেড়েছে", ai: "১০ বছরের ভাড়া আর ১০ বছরের কিস্তি পাশাপাশি দেখাবে", me: "বাড়তি টাকাটা আসলেই জমাতে পারবেন কি না, ভাববেন" },
  { q: "কাগজপত্র ঠিক আছে?", where: "দলিল, নামজারি, নকশার অনুমোদন", ai: "কী কী কাগজ দেখতে হয়, তার একটা খসড়া তালিকা দেবে", me: "উকিলকে দিয়ে আসল কাগজ দেখিয়ে নেবেন" },
  { q: "আয় কমে গেলে কী হবে?", where: "নিজের জমানো টাকা, সংসারের মাসের খরচ", ai: "ছয় মাস আয় না থাকলে কী হয়, হিসাব করে দেখাবে", me: "বাসার সবার সাথে বসে ঠিক করবেন" },
];

export function BreakDown() {
  const [at, setAt] = useState<number | null>(null);
  const [seen, setSeen] = useState<number[]>([]);
  const p = at === null ? null : PARTS[at];
  return (
    <Try title="বড় প্রশ্নটা ভেঙে ছোট করুন">
      <p className="bg-slate-950 px-5 py-4 text-[19px] font-medium leading-snug text-white">কিস্তিতে ফ্ল্যাট কিনব, নাকি ভাড়াই থাকব?</p>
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
  { text: "ঢাকার মেট্রোরেলের প্রথম অংশ চালু হয় ২০২২ সালের ডিসেম্বরে।", ok: true, why: "ঠিক আছে। খবরেই পাওয়া যায়।" },
  { text: "শুরুতে চলত উত্তরা থেকে আগারগাঁও পর্যন্ত।", ok: true, why: "ঠিক আছে।" },
  { text: "আগারগাঁও থেকে মতিঝিল অংশ চালু হয় ২০২৫ সালের মার্চে।", ok: false, why: "ভুল। চালু হয়েছে ২০২৩ সালের নভেম্বরে। তারিখ ভুল থাকলেও বাক্যটা পড়তে একদম ঠিক লাগে।" },
  { text: "এটা দক্ষিণ এশিয়ার প্রথম মেট্রো।", ok: false, why: "ভুল। কলকাতার মেট্রো চলছে ১৯৮৪ সাল থেকে। “প্রথম” বা “সবচেয়ে” লেখা দেখলেই মিলিয়ে নেবেন।" },
  { text: "এই লাইনটার নাম এমআরটি লাইন ৬।", ok: true, why: "ঠিক আছে।" },
  { text: "নগর যাতায়াত জার্নালের গবেষণা বলছে, ৯৮% যাত্রীর অফিসে আর দেরি হয় না।", ok: false, why: "বানানো। জার্নালের নাম আর সংখ্যা, দুটোই আমরা বসিয়েছি। সূত্রের নাম লেখা মানেই সূত্রটা আছে, এমন না।" },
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
/** What one family spends in a month, in thousands. The last month is the sum of ITEMS. */
const SPENT = [48, 46, 51, 49, 58, 63];
const ITEMS: [string, number][] = [["বাসা ভাড়া", 18], ["বাজার", 17.5], ["স্কুল আর কোচিং", 12], ["লোনের কিস্তি", 6], ["যাতায়াত", 5.5], ["ডাক্তার আর ওষুধ", 4]];
/** The food part of the same months. */
const FOOD = [16.2, 16.4, 16.1, 16.6, 17, 17.5];

function SpentLine() {
  const [at, setAt] = useState(5);
  const x = (i: number) => 30 + i * 108;
  const y = (v: number) => 210 - (v / 75) * 180;
  return (
    <>
      <svg viewBox="0 0 600 250" className="w-full" role="img" aria-label={MONTHS.map((m, i) => `${m} ${bn(SPENT[i])} হাজার টাকা`).join(", ")}>
        {[0, 25, 50, 75].map((v) => <line key={v} x1="0" x2="600" y1={y(v)} y2={y(v)} className="stroke-slate-200" />)}
        <polyline points={SPENT.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" strokeWidth="3" className="stroke-brand-600" />
        <line x1={x(at)} x2={x(at)} y1={y(75)} y2={y(0)} className="stroke-slate-400" />
        {SPENT.map((v, i) => <circle key={MONTHS[i]} cx={x(i)} cy={y(v)} r={i === at ? 9 : 6} strokeWidth="3" className="fill-brand-600 stroke-white" />)}
        <text x={Math.min(525, Math.max(75, x(at)))} y={y(SPENT[at]) - 20} textAnchor="middle" className="fill-slate-950 text-[30px] tb:text-[22px] font-medium">{bn(SPENT[at])} হাজার</text>
        {SPENT.map((_, i) => <rect key={i} x={x(i) - 54} y="0" width="108" height="250" fill="transparent" onPointerEnter={() => setAt(i)} onClick={() => setAt(i)} />)}
      </svg>
      <div className="-mt-3 grid grid-cols-6 text-center">
        {MONTHS.map((m, i) => <button key={m} type="button" aria-label={m} aria-pressed={i === at} onClick={() => setAt(i)} className={`min-h-11 cursor-pointer text-[13px] tb:text-[15px] ${i === at ? "font-medium text-brand-700" : "text-slate-600"}`}><span className="tb:hidden">{SHORT[i]}</span><span className="max-tb:hidden">{m}</span></button>)}
      </div>
    </>
  );
}

function FoodBars() {
  const [cut, setCut] = useState(true);
  const from = cut ? 16 : 0;
  return (
    <>
      <div className="flex h-[200px] items-end gap-2 border-b border-slate-400">
        {FOOD.map((v, i) => (
          <div key={MONTHS[i]} className="flex h-full flex-1 flex-col justify-end text-center text-[15px]">
            <span className="sr-only">{MONTHS[i]} </span>{bn(v)}
            <div className="mx-auto mt-1 w-full max-w-14 bg-brand-600 transition-[height] duration-500" style={{ height: `${((v - from) / (17.5 - from)) * 84}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2 text-center text-[13px] tb:text-[15px]" aria-hidden="true">{MONTHS.map((m, i) => <span key={m} className="flex-1"><span className="tb:hidden">{SHORT[i]}</span><span className="max-tb:hidden">{m}</span></span>)}</div>
      <div className="mt-4"><Pick label="গ্রাফের শুরু" value={cut ? "cut" : "zero"} onPick={(v) => setCut(v === "cut")} options={[["cut", "১৬ হাজার থেকে শুরু"], ["zero", "০ থেকে শুরু"]]} /></div>
    </>
  );
}

const QUESTIONS = {
  trend: { say: "বাড়ছে। ছয় মাসে মাসের খরচ ১৫ হাজার টাকা বেশি।", how: "সময়ের সাথে কী পাল্টায় দেখতে চাইলে লাইন গ্রাফ। যেকোনো মাসে চাপ দিন।" },
  best: { say: "ডিসেম্বরে বাসা ভাড়া আর বাজারেই গেছে অর্ধেকের বেশি।", how: "কোনটা বড় কোনটা ছোট দেখতে চাইলে বার গ্রাফ, বড় থেকে ছোট সাজানো।" },
  trick: { say: "বাজারের খরচ কি এক লাফে এত বেড়েছে?", how: "গ্রাফ ০ থেকে শুরু না হলে ছোট পার্থক্যও অনেক বড় লাগে। দুটোতেই চাপ দিয়ে দেখুন।" },
};

export function AskData() {
  const [q, setQ] = useState<keyof typeof QUESTIONS>("trend");
  return (
    <Try title="এক পরিবারের ছয় মাসের খরচকে প্রশ্ন করুন" note="পরিবার আর সংখ্যাগুলো বোঝানোর জন্য বানানো।">
      <Pick label="প্রশ্ন" value={q} onPick={setQ} options={[["trend", "খরচ বাড়ছে, না কমছে?"], ["best", "টাকা যাচ্ছে কোথায়?"], ["trick", "গ্রাফ কি ঠকাচ্ছে?"]]} />
      <p className="mt-5 text-[20px] font-medium" aria-live="polite">{QUESTIONS[q].say}</p>
      <div className="mt-3 min-h-[250px] tb:min-h-[300px]">
        {q === "trend" ? <SpentLine /> : q === "trick" ? <FoodBars /> : <ul className="space-y-3 pt-2">{ITEMS.map(([k, v], i) => <Row key={k} label={k} shown={`${bn(v)} হাজার টাকা`} share={v / 20} strong={i < 2} />)}</ul>}
      </div>
      <p className="mt-4 text-[17px] leading-normal">{QUESTIONS[q].how}</p>
    </Try>
  );
}

// ---------- Office ----------

const TALK = [["রিনা", "গত মাসে দেরিতে ডেলিভারির অভিযোগ এসেছে ৩৮টা।"], ["সজল", "২২টাই এক কুরিয়ারের। মঙ্গলবারের মধ্যে ওদের সাথে বসব।"], ["তানিয়া", "যাঁরা দেরিতে পেয়েছেন, আমি কালই তাঁদের ফোন করব।"], ["রিনা", "সামনের মাসে অভিযোগ ১০টার নিচে নামাতে হবে।"]];

export function MeetingTo() {
  const [as, setAs] = useState<"list" | "mail" | "slide">("list");
  return (
    <Try title="মিটিং শেষ। এখান থেকে কী বানাবেন?" note="মিটিং আর মানুষগুলো বানানো।">
      <ul className="space-y-1.5 bg-paper p-4 text-[16px] leading-snug">
        {TALK.map(([who, said]) => <li key={said}><b className="font-medium">{who}:</b> {said}</li>)}
      </ul>
      <div className="mt-4"><Pick label="কী বানাবেন" value={as} onPick={setAs} options={[["list", "কাজের তালিকা"], ["mail", "ইমেইল"], ["slide", "স্লাইড"]]} /></div>
      <div key={as} aria-live="polite" className="lift-in mt-4 min-h-[250px]">
        {as === "list" ? (
          <table className="w-full text-left text-[17px] leading-snug">
            <thead><tr className="border-b-2 border-slate-950 text-[15px]"><th className="py-2 pr-3 font-medium">কাজ</th><th className="py-2 pr-3 font-medium">কে</th><th className="py-2 font-medium">কবে</th></tr></thead>
            <tbody>
              {[["কুরিয়ারের সাথে বসা", "সজল", "মঙ্গলবার"], ["দেরিতে পাওয়া কাস্টমারদের ফোন", "তানিয়া", "কাল"], ["প্রতি সপ্তাহে অভিযোগ গোনা", "কেউ নেননি", "ঠিক হয়নি"]].map((r, i) => (
                <tr key={r[0]} className={`border-b border-slate-200 ${i === 2 ? "bg-amber-50" : ""}`}>{r.map((c) => <td key={c} className="py-3 pr-3">{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        ) : as === "mail" ? (
          <p className="whitespace-pre-line border-l-4 border-brand-600 pl-4 text-[18px] leading-relaxed">{"সবাইকে ধন্যবাদ।\nগত মাসের ৩৮টা অভিযোগের ২২টাই এক কুরিয়ারের। সজল মঙ্গলবারের মধ্যে ওদের সাথে বসবেন। তানিয়া কাল কাস্টমারদের ফোন করবেন। সামনের মাসে অভিযোগ ১০টার নিচে আনতে হবে।\nএকটা কাজ বাকি: প্রতি সপ্তাহে অভিযোগ কে গুনবেন?"}</p>
        ) : (
          <div className="flex aspect-video max-w-[460px] flex-col justify-between bg-brand-600 p-5 text-white tb:p-7">
            <p className="text-[24px] font-medium leading-tight tb:text-[32px]">৩৮টা অভিযোগের ২২টাই এক কুরিয়ারের</p>
            <ul className="space-y-1 text-[16px] tb:text-[18px]"><li>কুরিয়ারের সাথে বসা মঙ্গলবার</li><li>কাস্টমারদের ফোন কাল</li><li>লক্ষ্য: মাসে ১০টার কম</li></ul>
          </div>
        )}
      </div>
      {as === "list" ? <p className="mt-3 text-[17px] leading-normal">হলুদ ঘরটা দেখুন। কাজটার কথা মিটিংয়ে কেউ বলেননি, কিন্তু না গুনলে অভিযোগ কমল কি না জানবেন কীভাবে? এআইকে জিজ্ঞেস করলে এমন ফাঁকও বেরিয়ে আসে।</p> : null}
    </Try>
  );
}
