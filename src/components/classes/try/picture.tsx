"use client";

import { useState } from "react";
import { PICTURES } from "@/content/clips";
import { Pick, Try } from "./kit";

// One jar of honey, photographed on a messy desk. The words of the request decide what comes out.

const ASKS = {
  white: { name: "অনলাইন দোকানে", src: PICTURES.honeyWhite, back: "পেছনে একদম সাদা", light: "আলো নরম আর সমান", add: "পাশে মধু তোলার কাঠি", why: "দোকানের পাতায় পেছনটা সাদা থাকলে চোখ সোজা পণ্যে যায়।" },
  wood: { name: "ফেসবুক পোস্টে", src: PICTURES.honeyWood, back: "নিচে কাঠের টেবিল, পেছনে ঝাপসা গাছপালা", light: "সকালের রোদ", add: "পাশে কয়েকটা সবুজ পাতা", why: "ফেসবুকে মানুষ এক সেকেন্ড দেখে চলে যায়। কাঠ, পাতা আর রোদ থাকলে ছবিটা ঘরোয়া লাগে, চোখ আটকায়।" },
  eid: { name: "ঈদের অফারে", src: PICTURES.honeyEid, back: "পেছনে নীল রাত", light: "লণ্ঠনের হলুদ আলো", add: "বয়ামে লাল ফিতা", why: "কোন সময়ের ছবি, সেটা বললে এআই সেই সাজটাই আনে।" },
};

export function PictureWords() {
  const [use, setUse] = useState<keyof typeof ASKS>("white");
  // How much of the new picture shows, from the left edge of the frame.
  const [cut, setCut] = useState(65);
  const a = ASKS[use];
  return (
    <Try title="কথা পাল্টান, একই বয়ামের ছবি পাল্টে যাবে" note="ছবিগুলো আমরা আগে থেকে বানিয়ে রেখেছি। ক্লাসে নিজের পণ্য বা কাজের ছবি নিয়ে করবেন।">
      <Pick label="ছবিটা কোথায় দেবেন" value={use} onPick={setUse} options={[["white", ASKS.white.name], ["wood", ASKS.wood.name], ["eid", ASKS.eid.name]]} />
      <div className="relative mt-4 aspect-[4/3] w-full overflow-hidden bg-paper">
        {/* eslint-disable-next-line @next/next/no-img-element -- files of the site, already small */}
        <img src={PICTURES.honeyRaw} alt="ফোনে তোলা ছবি: এলোমেলো টেবিলে এক বয়াম মধু" width={800} height={600} className="absolute inset-0 h-full w-full object-cover" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={use} src={a.src} alt={`নতুন ছবি: এক বয়াম মধু, ${a.back}, ${a.light}, ${a.add}`} width={800} height={600} className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }} />
        <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${cut}%` }} />
        <span aria-hidden="true" className={`absolute left-0 top-0 bg-brand-600 px-3 py-1.5 text-[15px] font-medium text-white transition-opacity ${cut < 25 ? "opacity-0" : ""}`}>এআইয়ের পরে</span>
        <span aria-hidden="true" className={`absolute right-0 top-0 bg-slate-950 px-3 py-1.5 text-[15px] font-medium text-white transition-opacity ${cut > 78 ? "opacity-0" : ""}`}>ফোনে তোলা</span>
      </div>
      <label className="mt-2 block text-[16px]">
        টেনে আগে আর পরে মিলিয়ে দেখুন
        <input type="range" min={0} max={100} value={cut} onChange={(e) => setCut(Number(e.target.value))} className="block h-11 w-full accent-brand-600" />
      </label>
      <p className="mt-2 min-h-[178px] bg-paper p-4 text-[17px] leading-relaxed tb:min-h-[92px]" aria-live="polite">
        এই মধুর বয়ামের ছবিটা নতুন করে বানাও। {[a.back, a.light, a.add].map((w) => <span key={w}><b className="font-medium text-brand-700">{w}</b>। </span>)}বয়াম আর লেবেল যেমন আছে তেমনই থাকবে।
      </p>
      <p className="mt-4 min-h-[77px] text-[17px] leading-normal tb:min-h-[52px]">{a.why}</p>
    </Try>
  );
}
