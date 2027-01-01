"use client";

import { useState } from "react";
import { bn, chip, Pick, primary, quiet, Row, Try } from "./kit";

// ---------- How an AI thinks ----------

const WORDS = ["আজ বিকেলে", "কাল সকালে", "রবিবার", "আগামী সপ্তাহে"];
const START = [3, 4, 1.5, 1];
const CLUES: [string, number[]][] = [
  ["আজ বৃহস্পতিবার", [1, 0.2, 5, 1]],
  ["বসের মিটিং আজ সন্ধ্যায়", [9, 0.5, 0.1, 0.1]],
  ["হিসাবের ফাইল এখনো হাতে আসেনি", [0.2, 0.7, 1.5, 6]],
];

export function NextWord() {
  const [on, setOn] = useState<boolean[]>([false, false, false]);
  const weight = START.map((w, i) => CLUES.reduce((v, [, by], k) => (on[k] ? v * by[i] : v), w));
  const sum = weight.reduce((a, b) => a + b);
  const top = weight.indexOf(Math.max(...weight));
  return (
    <Try title="এআইকে আরেকটু জানান, দেখুন আন্দাজ কীভাবে পাল্টায়" note="এআই এভাবেই পরের শব্দটা বেছে নেয়। এখানকার সংখ্যাগুলো বোঝানোর জন্য বানানো।">
      <div className="flex flex-wrap gap-2" role="group" aria-label="এআইকে যা জানাবেন">
        {CLUES.map(([text], k) => (
          <button key={text} type="button" aria-pressed={on[k]} onClick={() => setOn(on.map((v, i) => (i === k ? !v : v)))} className={chip(on[k])}>{text}</button>
        ))}
      </div>
      <p className="mt-6 text-[24px] leading-normal tb:text-[28px]" aria-live="polite">
        স্যার, রিপোর্টটা <b className="border-b-4 border-brand-600 font-medium text-brand-700">{WORDS[top]}</b> পাঠিয়ে দেব।
      </p>
      <ul className="mt-5 space-y-3">
        {WORDS.map((p, i) => <Row key={p} label={p} shown={`${bn(Math.round((weight[i] / sum) * 100))}%`} share={weight[i] / sum} strong={i === top} />)}
      </ul>
    </Try>
  );
}

// ---------- From a thought to a request ----------

const ASKS = [
  { q: "", add: "বেতন বাড়ানোর জন্য একটা ইমেইল লিখে দাও।", out: "মহোদয়, যথাবিহিত সম্মানপূর্বক জানাচ্ছি যে, আমি দীর্ঘদিন যাবৎ নিষ্ঠার সাথে কাজ করছি। আমার বেতন বৃদ্ধির বিষয়টি বিবেচনা করবেন।" },
  { q: "কাকে লিখছি?", add: "আমার বসকে। ব্যস্ত মানুষ, ছোট করে বললে পড়েন।", out: "স্যার, আমার বেতনটা নিয়ে একটু কথা বলতে চাই। অনেক দিন ধরে মন দিয়ে কাজ করছি।" },
  { q: "আমি কী জানি, যা এআই জানে না?", add: "দুই বছর বেতন বাড়েনি। ছয় মাস ধরে আরেকজনের কাজও করছি।", out: "স্যার, আমার বেতনটা নিয়ে একটু কথা বলতে চাই। দুই বছর ধরে বেতন একই আছে। আর গত ছয় মাস নিজের কাজের সাথে আরেকজনের কাজও করছি।" },
  { q: "পড়ে তিনি কী করবেন?", add: "এই সপ্তাহে ১৫ মিনিট সময় দেবেন।", out: "স্যার, আমার বেতনটা নিয়ে একটু কথা বলতে চাই। দুই বছর ধরে বেতন একই আছে। আর গত ছয় মাস নিজের কাজের সাথে আরেকজনের কাজও করছি। এই সপ্তাহে ১৫ মিনিট সময় দিতে পারবেন?" },
  { q: "কেমন হলে আমার ভালো লাগবে?", add: "তিন লাইনে। অভিযোগ মনে হয়, এমন কিছু থাকবে না।", out: "স্যার, গত ছয় মাস নিজের কাজের সাথে আরেকজনের কাজটাও সামলাচ্ছি।\nবেতন দুই বছর আগে যা ছিল তাই আছে। এটা নিয়ে আপনার সাথে একটু বসতে চাই।\nএই সপ্তাহে ১৫ মিনিট সময় হবে?" },
];

export function Ladder() {
  const [at, setAt] = useState(0);
  const last = at === ASKS.length - 1;
  return (
    <Try title="বেতন বাড়ানোর ইমেইল। একটা একটা করে কথা যোগ করুন" note="উত্তরগুলো আগে থেকে লেখা। ক্লাসে নিজের কাজ নিয়ে সরাসরি এআইয়ের সাথে করবেন।">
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
                আপনি বলেছিলেন {bn(guess)}। {guess > 70 ? "আসলে তার চেয়ে কম।" : guess >= 60 ? "ঠিক ধরেছেন।" : "আসলে তার চেয়ে বেশি, তবু এআই ছাড়া যতজন, তার চেয়ে কম।"} গোছানো উত্তর মানেই ঠিক উত্তর না। তাই আগে ঠিক করুন, কোন কাজটা নিজে করবেন।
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
