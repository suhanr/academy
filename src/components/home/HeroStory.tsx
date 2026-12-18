"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { HeroVortex } from "@/components/art/HeroVortex";

/**
 * Phones and tablets: the hero as a short story told while you scroll.
 *
 * The stage stays pinned to the screen (position: sticky) inside a tall track, and the scroll position
 * moves a "focus" along a list: the headline, each sentence of the lead, then the video with its buttons.
 * The item in focus is bright and centred, the one before drifts up and dims, the next waits below,
 * dim. A dark layer over the moving background deepens as the reading starts, so the words stay easy
 * to read. Scrolling itself is never hijacked: it is the normal page scroll, only the picture follows it.
 *
 * All text is in the page from the start (screen readers read it in order). With reduced motion
 * (see globals.css) the track collapses and everything is shown in a plain column.
 *
 * Only transform and opacity change, written straight to the elements on each animation frame, so
 * React does not re-render while scrolling.
 */
const LEAD = 0.05; // part of the track spent on the opening picture (before the focus starts to move)
const TAIL = 0.06; // part of the track the finished scene holds before the page moves on
const PER_ITEM = 62; // screens of scroll per item, in svh

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** 1 in focus, ~0.18 one step away, 0 beyond. `ahead` items (not yet reached) can fade faster. */
function weight(d: number, ahead: number) {
  const a = Math.abs(d);
  const k = d > 0 ? ahead : 0.8;
  if (a <= 1) return 1 - k * a;
  const rest = 1 - k;
  return Math.max(0, rest * (1 - (a - 1) / 0.6));
}

export function HeroStory({
  headline,
  sentences,
  video,
  scrollLabel,
  skipLabel,
}: {
  headline: ReactNode;
  sentences: ReactNode[];
  video: ReactNode;
  scrollLabel: string;
  skipLabel: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const scrim = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const count = sentences.length + 2; // headline, sentences, video

  useEffect(() => {
    const trackEl = track.current;
    const stageEl = stage.current;
    if (!trackEl || !stageEl) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let sh = 0;
    let th = 0;
    const measure = () => {
      sh = stageEl.clientHeight;
      th = trackEl.offsetHeight;
    };
    const update = () => {
      raf = 0;
      const top = trackEl.getBoundingClientRect().top;
      const p = clamp(-top / Math.max(1, th - sh));
      const q = clamp((p - LEAD) / (1 - LEAD - TAIL));
      const f = -1 + q * (count - 1); // focus: -1 headline, 0..n-1 sentences, n video
      const step = sh * 0.3;
      items.current.forEach((el, i) => {
        if (!el) return;
        const isVideo = i === count - 1;
        const d = i - 1 - f;
        const o = weight(d, isVideo ? 1.1 : 0.8);
        const s = 1 - Math.min(1, Math.abs(d)) * 0.06;
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translate3d(0,calc(-50% + ${(d * step).toFixed(1)}px),0) scale(${s.toFixed(3)})`;
        el.style.pointerEvents = o > 0.6 ? "auto" : "none";
      });
      if (scrim.current) scrim.current.style.opacity = (0.3 + 0.7 * clamp(f + 1) - 0.15 * clamp(f - (count - 3))).toFixed(3);
      if (bar.current) bar.current.style.transform = `scaleY(${p.toFixed(3)})`;
      if (hint.current) hint.current.style.opacity = String(clamp(1 - p / 0.03));
      if (skip.current) {
        const v = clamp(1 - (f - (count - 4)) / 0.6) * clamp(p / 0.04);
        skip.current.style.opacity = v.toFixed(3);
        skip.current.style.pointerEvents = v > 0.5 ? "auto" : "none";
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onResize = () => {
      measure();
      onScroll();
    };
    measure();
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [count]);

  const jumpToVideo = () => {
    const el = track.current;
    if (!el) return;
    const travel = el.offsetHeight - (stage.current?.clientHeight ?? 0);
    const y = el.getBoundingClientRect().top + window.scrollY + travel * (1 - TAIL * 0.5);
    window.scrollTo({ top: y, behavior: "smooth" });
  };

  const itemClass = "story-item absolute inset-x-0 top-1/2 mx-auto w-full max-w-[40rem] px-page will-change-[transform,opacity]";
  const itemStyle = (i: number) => ({ opacity: i === 0 ? 1 : 0, transform: "translate3d(0,-50%,0)", pointerEvents: i === 0 ? ("auto" as const) : ("none" as const) });

  return (
    <div ref={track} className="story-track relative" style={{ height: `${Math.round((count - 1) * PER_ITEM + 100)}svh` }}>
      <div ref={stage} className="story-stage sticky top-0 h-svh overflow-hidden bg-[linear-gradient(#0a4a9e_0%,#07306a_55%,#010916_100%)]">
        {/* The opening picture: the moving background, then a dark layer that deepens once reading starts. */}
        <div className="story-fx absolute inset-0">
          <HeroVortex />
        </div>
        <div ref={scrim} className="story-fx pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgb(1_9_22/0.9),rgb(1_9_22/0.55)_75%)]" style={{ opacity: 0.3 }} />

        {/* Scenes */}
        <div ref={(el) => {
            items.current[0] = el;
          }} className={itemClass} style={itemStyle(0)}>
          <div className="lift-in" style={{ animationDelay: "1.1s" }}>
            {headline}
          </div>
        </div>
        {sentences.map((s, k) => (
          <div key={k} ref={(el) => {
              items.current[k + 1] = el;
            }} className={`${itemClass} text-white`} style={itemStyle(k + 1)}>
            {s}
          </div>
        ))}
        <div ref={(el) => {
            items.current[count - 1] = el;
          }} className={itemClass} style={itemStyle(count - 1)}>
          {video}
        </div>

        {/* Reading aids: a thin progress line, a scroll hint, and a way to skip to the video. */}
        <div aria-hidden="true" className="story-fx pointer-events-none absolute bottom-[16%] right-[7px] top-[16%] w-px bg-white/15">
          <span ref={bar} className="absolute inset-0 origin-top bg-white/70" style={{ transform: "scaleY(0)" }} />
        </div>
        <div ref={hint} aria-hidden="true" className="story-fx pointer-events-none absolute inset-x-0 bottom-7">
          <div className="lift-in flex flex-col items-center gap-2 text-white/80" style={{ animationDelay: "2.2s" }}>
            <span className="label">{scrollLabel}</span>
            <span className="story-hint block h-8 w-px bg-white/60" />
          </div>
        </div>
        <button
          ref={skip}
          type="button"
          onClick={jumpToVideo}
          className="story-fx label absolute bottom-5 right-5 border border-white/30 bg-ink/50 px-3 py-2 text-white/85 backdrop-blur-sm"
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          {skipLabel} ↓
        </button>
      </div>
    </div>
  );
}
