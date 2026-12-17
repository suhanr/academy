"use client";

import { useState } from "react";

type Voice = { tab: string; quote: string };

/** Example prompts by profession: square tabs, one big quote, and Prev / Next under it. */
export function VoiceTabs({ voices, role, prev, next, locale }: { voices: Voice[]; role: string; prev: string; next: string; locale: string }) {
  const [i, setI] = useState(0);
  const n = (v: number) => new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }).format(v);
  const go = (d: number) => setI((c) => (c + d + voices.length) % voices.length);
  const v = voices[i]!;
  return (
    <div>
      <div role="tablist" aria-label={role} className="flex flex-wrap gap-2">
        {voices.map((x, k) => (
          <button
            key={x.tab}
            type="button"
            role="tab"
            id={`voice-tab-${k}`}
            aria-selected={k === i}
            aria-controls="voice-panel"
            onClick={() => setI(k)}
            className={`inline-flex h-10 items-center px-4 text-[15px] font-medium transition-colors ${k === i ? "bg-white text-brand-600" : "bg-white/[0.16] text-white hover:bg-white/25"}`}
          >
            {x.tab}
          </button>
        ))}
      </div>
      <figure id="voice-panel" role="tabpanel" aria-labelledby={`voice-tab-${i}`} className="mt-16">
        <blockquote key={i} className="jost t-quote lift-in min-h-[190px] max-w-[70rem] text-white">
          “{v.quote}”
        </blockquote>
        <figcaption className="mt-12 flex flex-wrap items-end justify-between gap-6 border-t border-white/40 pt-4">
          <div>
            <p className="text-lg font-medium">{v.tab}</p>
            <p className="label mt-1 text-white/80">{role}</p>
          </div>
          <div className="label flex items-center gap-5">
            <button type="button" onClick={() => go(-1)} className="cursor-pointer transition-opacity hover:opacity-70">
              [ {prev} ]
            </button>
            <span aria-live="polite">
              {n(i + 1)} / {n(voices.length)}
            </span>
            <button type="button" onClick={() => go(1)} className="cursor-pointer transition-opacity hover:opacity-70">
              [ {next} ]
            </button>
          </div>
        </figcaption>
      </figure>
    </div>
  );
}
