"use client";

import { useState } from "react";
import { bn, chip, Pick, primary, quiet, Row, Try } from "./kit";

// ---------- How an AI thinks ----------

const PLACES = ["অফিসে", "বাজারে", "গ্রামের বাড়ি", "হাসপাতালে"];
const START = [4, 3, 2, 1];
const CLUES: [string, number[]][] = [
  ["আমি ব্যাংকে চাকরি করি", [5, 1, 1, 1]],
  ["কাল শুক্রবার", [0.1, 3, 1.2, 1]],
  ["ঈদের ছুটি শুরু", [0.1, 1, 9, 1]],
];

export function NextWord() {
  const [on, setOn] = useState<boolean[]>([false, false, false]);
  const weight = START.map((w, i) => CLUES.reduce((v, [, by], k) => (on[k] ? v * by[i] : v), w));
  const sum = weight.reduce((a, b) => a + b);
  const top = weight.indexOf(Math.max(...weight));
  return (
    <Try title="এআইকে আরেকটু জানান, দেখুন আন্দাজ কীভাবে বদলায়" note="এআই এভাবেই পরের শব্দ বাছে। এখানকার সংখ্যাগুলো বোঝানোর জন্য বানানো।">
      <div className="flex flex-wrap gap-2" role="group" aria-label="এআইকে যা জানাবেন">
        {CLUES.map(([text], k) => (
          <button key={text} type="button" aria-pressed={on[k]} onClick={() => setOn(on.map((v, i) => (i === k ? !v : v)))} className={chip(on[k])}>{text}</button>
        ))}
      </div>
      <p className="mt-6 text-[24px] leading-normal tb:text-[28px]" aria-live="polite">
        কাল সকালে আমি <b className="border-b-4 border-brand-600 font-medium text-brand-700">{PLACES[top]}</b> যাব।
      </p>
      <ul className="mt-5 space-y-3">
        {PLACES.map((p, i) => <Row key={p} label={p} shown={`${bn(Math.round((weight[i] / sum) * 100))}%`} share={weight[i] / sum} strong={i === top} />)}
      </ul>
    </Try>
  );
}

// ---------- From a thought to a request ----------

const ASKS = [
  { q: "", add: "ঈদের জন্য দোকানের একটা পোস্ট লাগবে।", out: "ঈদ মোবারক! আমাদের দোকানে আসুন, দারুণ সব পণ্য কিনুন।" },
  { q: "কার জন্য লিখছি?", add: "যে মায়েরা অনলাইনে বাচ্চার জামা কেনেন।", out: "বাচ্চার ঈদের জামা কেনা হয়েছে? আমাদের দোকানে দারুণ কালেকশন আছে।" },
  { q: "পড়ে তাঁরা কী করবেন?", add: "বাচ্চার বয়স লিখে ইনবক্সে পাঠাবেন।", out: "বাচ্চার ঈদের জামা কেনা হয়েছে? ইনবক্সে বয়সটা লিখুন, দারুণ কালেকশনের ছবি পাঠাচ্ছি।" },
  { q: "আমি কী জানি, যা এআই জানে না?", add: "২৫ রোজার পরে অর্ডার দিলে ঈদের আগে পৌঁছায় না।", out: "বাচ্চার ঈদের জামা কেনা হয়েছে? ইনবক্সে বয়সটা লিখুন, দারুণ কালেকশনের ছবি পাঠাচ্ছি। ২৫ রোজার মধ্যে অর্ডার দিলে ঈদের আগেই হাতে পাবেন।" },
  { q: "কেমন হলে আমার ভালো লাগবে?", add: "তিন লাইনে, বাড়িয়ে বলা কথা ছাড়া।", out: "বাচ্চার ঈদের জামা এখনো বাকি?\nইনবক্সে বয়সটা লিখুন, মাপ মিলিয়ে ছবি পাঠাচ্ছি।\n২৫ রোজার মধ্যে অর্ডার দিলে ঈদের আগেই হাতে পাবেন।" },
];

export function Ladder() {
  const [at, setAt] = useState(0);
  const last = at === ASKS.length - 1;
  return (
    <Try title="একটা ছোট চিন্তা থেকে পুরো কথাটা বের করুন" note="উত্তরগুলো আগে থেকে লেখা। ক্লাসে নিজের কাজ দিয়ে সরাসরি করবেন।">
      <p className="text-[16px] font-medium text-slate-600">আপনি এআইকে যা বলছেন</p>
      <ul className="mt-2 space-y-2">
        {ASKS.slice(0, at + 1).map((a) => (
          <li key={a.add} className="lift-in bg-paper px-4 py-3 text-[17px] leading-snug">
            {a.q ? <span className="mb-0.5 block text-[15px] font-medium text-brand-700">{a.q}</span> : null}
            {a.add}
          </li>
        ))}
      </ul>
      {last ? (
        <button type="button" onClick={() => setAt(0)} className={`${quiet} mt-3`}>আবার শুরু থেকে</button>
      ) : (
        <button type="button" onClick={() => setAt(at + 1)} className={`${primary} mt-3`}>আরেকটা প্রশ্ন ভাবুন: {ASKS[at + 1].q}</button>
      )}
      <div className="mt-5 border-l-4 border-brand-600 pl-4">
        <p className="text-[16px] font-medium text-slate-600">এআইয়ের উত্তর</p>
        <p className="mt-1 whitespace-pre-line text-[19px] leading-normal" aria-live="polite">{ASKS[at].out}</p>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[16px]">
        <span>এআইকে আন্দাজ করতে হচ্ছে</span>
        <span className="flex gap-1" role="img" aria-label={`৫ ভাগের ${bn(4 - at)} ভাগ`}>
          {ASKS.map((a, i) => <span key={a.add} className={`h-4 w-7 transition-colors ${i < 4 - at ? "bg-slate-500" : "bg-slate-100"}`} />)}
        </span>
        <span className="font-medium">{["অনেকটাই", "বেশ কিছু", "কিছুটা", "অল্প একটু", "প্রায় কিছুই না"][at]}</span>
      </div>
    </Try>
  );
}

// ---------- What to hand over ----------

const PAPER = "https://mitsloan.mit.edu/sites/default/files/2023-10/SSRN-id4573321.pdf";

export function HandOver() {
  const [tab, setTab] = useState<"in" | "out">("in");
  const [guess, setGuess] = useState(90);
  const [shown, setShown] = useState(false);
  return (
    <Try title="৭৫৮ জন পরামর্শককে এআই দেওয়া হলো। কী হলো?">
      <Pick label="কাজের ধরন" value={tab} onPick={setTab} options={[["in", "যে কাজ এআই ভালো পারে"], ["out", "যে কাজে এআই আটকে যায়"]]} />
      <div className="mt-6 min-h-[300px]">
        {tab === "in" ? (
          <dl className="grid gap-px bg-slate-200 tb:grid-cols-3">
            {[["১২.২%", "বেশি কাজ শেষ হয়েছে"], ["২৫.১%", "কম সময় লেগেছে"], ["৪০%-এর বেশি", "ভালো হয়েছে কাজের মান"]].map(([big, text]) => (
              <div key={text} className="flex flex-col-reverse justify-end gap-1 bg-white py-4 tb:px-5 tb:first:pl-0">
                <dt className="text-[17px] leading-snug">{text}</dt>
                <dd className="text-[34px] font-medium leading-tight text-brand-700">{big}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <>
            <p className="text-[18px] leading-normal">এবার এমন একটা হিসাব, যেখানে এআইয়ের উত্তরে ফাঁদ ছিল। এআই ছাড়া ১০০ জনে প্রায় ৮৪ জন ঠিক উত্তর দিয়েছেন। এআই নিয়ে কতজন?</p>
            {shown ? (
              <ul className="mt-5 space-y-3">
                <Row label="এআই ছাড়া" shown="৮৪.৫%" share={0.845} strong={false} />
                <Row label="শুধু এআই দেওয়া হয়েছে" shown="৭০%" share={0.7} />
                <Row label="এআই আর ব্যবহারের ট্রেনিং দেওয়া হয়েছে" shown="৬০%" share={0.6} />
              </ul>
            ) : (
              <label className="mt-5 block text-[17px]">
                আপনার আন্দাজ: <b className="font-medium text-brand-700">{bn(guess)} জন</b>
                <input type="range" min={0} max={100} value={guess} onChange={(e) => setGuess(Number(e.target.value))} className="mt-3 block h-11 w-full accent-brand-600" />
              </label>
            )}
            {shown ? (
              <p className="mt-5 text-[17px] leading-normal" aria-live="polite">
                আপনি বলেছিলেন {bn(guess)}। {guess > 70 ? "আসলে তার চেয়ে কম।" : guess >= 60 ? "ঠিক ধরেছেন।" : "আসলে তার চেয়ে বেশি, তবু এআই ছাড়া যতজন, তার চেয়ে কম।"} গোছানো উত্তর মানেই ঠিক উত্তর না। তাই আগে ঠিক করবেন, কোন কাজটা নিজের হাতে রাখবেন।
              </p>
            ) : (
              <button type="button" onClick={() => setShown(true)} className={`${primary} mt-3`}>উত্তর দেখুন</button>
            )}
          </>
        )}
      </div>
      <p className="mt-5 text-[15px] leading-normal text-slate-600">
        তথ্য: <a href={PAPER} target="_blank" rel="noopener noreferrer" className="inline-block py-1 underline underline-offset-4">Harvard ও BCG-র গবেষণা, ২০২৩</a>। GPT-4 দিয়ে করা।
      </p>
    </Try>
  );
}
