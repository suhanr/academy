"use client";

import { Fragment, useEffect, useMemo, useRef, type FocusEvent, type ReactNode } from "react";
import { HeroVortex } from "@/components/art/HeroVortex";

/**
 * The hero as a short story told while you scroll.
 *
 * The stage stays pinned to the screen (position: sticky) inside a tall track, and the scroll position
 * moves a "focus" along a list: the headline, each sentence of the lead, then the video with its buttons.
 *
 * What makes it read well:
 *  - the focus is smoothed (eased towards the scroll position every frame), so a flick or a stop never
 *    jerks the text; it glides, then settles;
 *  - each item has a resting plateau: while you scroll through the middle of its slot it stays put, bright
 *    and centred, so there is time to read it; the move to the next one happens in the rest of the slot;
 *  - as a sentence approaches, its words light up one after another (like a reading light) and stay lit;
 *    the key phrases get a blue underline that draws itself, and a thin blue bar marks the line in focus;
 *  - the sentence before drifts up and dims, the next waits below, dim; a dark layer over the moving
 *    background deepens once reading starts.
 *
 * Scrolling itself is never hijacked: it is the normal page scroll, only the picture follows it.
 * All text is in the page from the start (screen readers read it in order). With reduced motion (see
 * globals.css) the track collapses and everything is shown in a plain column.
 * Only transform and opacity change, written straight to the elements on each frame, so React does
 * not re-render while scrolling.
 */
const LEAD = 0.05; // part of the track spent on the opening picture (before the focus starts to move)
const TAIL = 0.06; // part of the track the finished scene holds before the page moves on
const PER_ITEM = 64; // screens of scroll per item, in svh
const REST = 0.34; // share of an item's slot (middle) where it stays put
const END = 1 - TAIL * 0.5; // where the video rests
const EASE = 9; // how fast the focus catches up with the scroll (per second)

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Focus after the resting plateaus: flat near each whole number, a smooth move in between. */
function settle(f: number) {
  const i = Math.round(f);
  const u = f - i; // -0.5 .. 0.5
  const x = clamp((Math.abs(u) * 2 - REST) / (1 - REST));
  return i + Math.sign(u) * smooth(x) * 0.5;
}

/** 1 in focus, dimmer one step away, 0 beyond. `behind` is the share kept by what was already read, `ahead` by what is next. */
function weight(d: number, ahead: number, behind = 0.8) {
  const a = Math.abs(d);
  const k = d > 0 ? ahead : behind;
  if (a <= 1) return 1 - k * a;
  return Math.max(0, (1 - k) * (1 - (a - 1) / 0.6));
}

type Token = { w: string; em: boolean };
/** "{braces}" mark the key phrases. */
function tokens(text: string): Token[] {
  const out: Token[] = [];
  text.split(/(\{[^}]*\})/).forEach((part) => {
    const em = part.startsWith("{") && part.endsWith("}");
    (em ? part.slice(1, -1) : part)
      .split(/\s+/)
      .filter(Boolean)
      .forEach((w) => out.push({ w, em }));
  });
  return out;
}

export function HeroStory({
  headline,
  sentences,
  video,
  scrollLabel,
  skipLabel,
}: {
  headline: ReactNode;
  /** `cue` marks the last sentence, the one that points to the video: it gets a video icon and a scroll indicator. */
  sentences: { text: string; size: string; cue?: boolean }[];
  video: ReactNode;
  scrollLabel: string;
  skipLabel: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const scrim = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const count = sentences.length + 2; // headline, sentences, video
  const parsed = useMemo(() => sentences.map((s) => ({ ...s, words: tokens(s.text) })), [sentences]);

  useEffect(() => {
    const trackEl = track.current;
    const stageEl = stage.current;
    if (!trackEl || !stageEl) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    // Cache the little pieces inside each sentence once.
    const bars = items.current.map((el) => el?.querySelector<HTMLElement>("[data-bar]") ?? null);
    const words = items.current.map((el) => (el ? Array.from(el.querySelectorAll<HTMLElement>("[data-w]")) : []));

    let raf = 0;
    let sh = 0;
    let th = 0;
    let wide = false; // desktop: the items sit further apart
    let rest = 0; // how far the video block sits below the middle once it has arrived, so the stage has no big empty gap under it
    let last = 0;
    let tf = -1; // target focus (from the scroll position) and progress
    let tp = 0;
    let cf = -1; // current, eased
    let cp = 0;

    const measure = () => {
      sh = stageEl.clientHeight;
      wide = window.innerWidth >= 1200;
      th = trackEl.offsetHeight;
      const v = items.current[count - 1];
      rest = v ? Math.max(0, sh / 2 - v.offsetHeight / 2 - 26) : 0;
    };
    const target = () => {
      const top = trackEl.getBoundingClientRect().top;
      tp = clamp(-top / Math.max(1, th - sh));
      tf = -1 + clamp((tp - LEAD) / (1 - LEAD - TAIL)) * (count - 1); // -1 headline, 0..n-1 sentences, n video
    };
    const render = () => {
      const f = settle(cf);
      const step = sh * (wide ? 0.42 : 0.31);
      items.current.forEach((el, i) => {
        if (!el) return;
        const isVideo = i === count - 1;
        const d = i - 1 - f;
        const o = weight(d, isVideo ? 1.1 : 0.68, wide ? 0.92 : 0.8);
        const s = 1 - Math.min(1, Math.abs(d)) * 0.06;
        el.style.opacity = o.toFixed(3);
        // At the end the video sits low so there is no empty gap under its buttons. The cue sentence above it follows part of
        // the way down, so there is no big empty gap above the video either.
        const lift = isVideo ? rest * 0.8 : i === count - 2 ? rest * 0.5 * clamp(f - (count - 3)) : 0;
        el.style.transform = `translate3d(0,calc(-50% + ${(d * step + lift).toFixed(1)}px),0) scale(${s.toFixed(3)})`;
        el.style.pointerEvents = o > 0.6 ? "auto" : "none";
        if (i > 0 && !isVideo) {
          // Reading light: words come on one after another as the sentence approaches, then stay lit.
          const idx = i - 1;
          const r = clamp((cf - (idx - 0.95)) / 0.8);
          const list = words[i];
          const n = list.length;
          for (let k = 0; k < n; k++) list[k].style.opacity = (0.45 + 0.55 * clamp(r * (n + 2) - k)).toFixed(3);
          el.style.setProperty("--hl", smooth(clamp((o - 0.55) / 0.45)).toFixed(3));
          const b = bars[i];
          if (b) b.style.transform = `scaleY(${smooth(clamp((o - 0.4) / 0.6)).toFixed(3)})`;
        }
      });
      if (scrim.current) scrim.current.style.opacity = (0.3 + 0.7 * clamp(cf + 1) - 0.15 * clamp(cf - (count - 3))).toFixed(3);
      if (bar.current) bar.current.style.transform = `scaleY(${cp.toFixed(3)})`;
      if (hint.current) hint.current.style.opacity = String(clamp(1 - cp / 0.03));
      if (skip.current) {
        const v = clamp(1 - (cf - (count - 4)) / 0.6) * clamp(cp / 0.04);
        skip.current.style.opacity = v.toFixed(3);
        skip.current.style.pointerEvents = v > 0.5 ? "auto" : "none";
        skip.current.tabIndex = v > 0.5 ? 0 : -1;
      }
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const k = 1 - Math.exp(-dt * EASE);
      cf += (tf - cf) * k;
      cp += (tp - cp) * k;
      if (Math.abs(tf - cf) < 0.0006 && Math.abs(tp - cp) < 0.0006) {
        cf = tf;
        cp = tp;
        render();
        raf = 0;
        last = 0;
        return;
      }
      render();
      raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      target();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onResize = () => {
      measure();
      kick();
    };
    measure();
    target();
    cf = tf;
    cp = tp;
    render();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", onResize);
    };
  }, [count]);

  // While the video plays the rest of the stage dims (the card announces itself with "videocard-active").
  useEffect(() => {
    const stageEl = stage.current;
    if (!stageEl) return;
    const onActive = (e: Event) => {
      const on = (e as CustomEvent<boolean>).detail;
      if (dim.current) dim.current.style.opacity = on ? "1" : "0";
      // The moving background stops drawing while the video plays (it is dimmed anyway), so the video gets the whole machine.
      if (bg.current) bg.current.style.display = on ? "none" : "";
      // The buttons under the card step aside on desktop so the card can use the height (see globals.css).
      if (on) stageEl.dataset.playing = "";
      else delete stageEl.dataset.playing;
    };
    stageEl.addEventListener("videocard-active", onActive);
    return () => stageEl.removeEventListener("videocard-active", onActive);
  }, []);

  const travelTo = (share: number, behavior: ScrollBehavior) => {
    const el = track.current;
    if (!el) return;
    const travel = el.offsetHeight - (stage.current?.clientHeight ?? 0);
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + travel * share, behavior });
  };
  const jumpToVideo = () => travelTo(END, "smooth");
  // Someone moving with the Tab key reaches buttons of a scene that is not on the stage: bring that scene on.
  const onSceneFocus = (e: FocusEvent<HTMLDivElement>) => {
    const scene = e.currentTarget;
    if (e.target.matches(":focus-visible") && Number(scene.style.opacity) < 0.9) travelTo(Number(scene.dataset.at), "auto");
  };

  const itemClass = "story-item absolute inset-x-0 top-1/2 mx-auto w-full max-w-[40rem] px-page will-change-[transform,opacity] tb:max-w-[52rem]";
  const textWidth = "dt:max-w-[68rem]";
  const videoWidth = "dt:max-w-[96rem]";
  const itemStyle = (i: number) => ({ opacity: i === 0 ? 1 : 0, transform: "translate3d(0,-50%,0)", pointerEvents: i === 0 ? ("auto" as const) : ("none" as const) });

  return (
    <div ref={track} className="story-track relative" style={{ height: `${Math.round((count - 1) * PER_ITEM + 100)}svh` }}>
      <div ref={stage} className="story-stage sticky top-0 h-svh overflow-hidden bg-[linear-gradient(#0a4a9e_0%,#07306a_55%,#010916_100%)]">
        {/* The opening picture: the moving background, then a dark layer that deepens once reading starts. */}
        <div ref={bg} className="story-fx absolute inset-0">
          <HeroVortex />
        </div>
        <div ref={scrim} className="story-fx pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgb(1_9_22/0.9),rgb(1_9_22/0.55)_75%)]" style={{ opacity: 0.3 }} />

        {/* The bottom edge melts into the page colour, so the moving background does not end in a hard line. */}
        <div aria-hidden="true" className="story-fx pointer-events-none absolute inset-x-0 bottom-0 h-[26%] bg-[linear-gradient(transparent,#010916_92%)]" />

        {/* Scenes */}
        <div
          ref={(el) => {
            items.current[0] = el;
          }}
          className={`${itemClass} ${textWidth}`}
          style={itemStyle(0)}
          data-at={0}
          onFocus={onSceneFocus}
        >
          <div className="lift-in text-center" style={{ animationDelay: "1.1s" }}>
            {headline}
          </div>
        </div>
        {parsed.map((s, k) => (
          <div
            key={k}
            ref={(el) => {
              items.current[k + 1] = el;
            }}
            className={`${itemClass} ${textWidth} text-white`}
            style={itemStyle(k + 1)}
          >
            <div className={`relative ${s.cue ? "" : "pl-4"}`}>
              {s.cue ? null : <span data-bar aria-hidden="true" className="absolute bottom-1 left-0 top-1 w-[3px] origin-center rounded-full bg-[#8fc6ff]" style={{ transform: "scaleY(0)" }} />}
              <div className={s.cue ? "flex items-start gap-3.5" : ""}>
                {s.cue ? (
                  <span aria-hidden="true" className="story-cue-icon relative mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#8fc6ff]/70 bg-[#8fc6ff]/15 text-[#8fc6ff]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
                    </svg>
                  </span>
                ) : null}
                <p className={`${s.size} [text-wrap:pretty]`}>
                  {s.words.map((t, j) => (
                    <Fragment key={j}>
                      {j > 0 ? " " : null}
                      {t.em ? (
                        <strong data-w className={`${s.cue ? "" : "story-em "}font-semibold text-[#8fc6ff]`}>
                          {t.w}
                        </strong>
                      ) : (
                        <span data-w>{t.w}</span>
                      )}
                    </Fragment>
                  ))}
                </p>
              </div>
              {s.cue ? (
                <div aria-hidden="true" className="story-chevs mt-5 flex flex-col items-center text-[#8fc6ff]">
                  {[0, 1, 2].map((c) => (
                    <svg key={c} viewBox="0 0 24 24" className="story-chev -mt-2.5 h-6 w-6 first:mt-0" style={{ animationDelay: `${c * 0.18}s` }} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        <div ref={dim} aria-hidden="true" className="story-fx pointer-events-none absolute inset-0 hidden bg-ink/85 opacity-0 transition-opacity duration-500 dt:block" />
        <div
          ref={(el) => {
            items.current[count - 1] = el;
          }}
          className={`${itemClass} ${videoWidth}`}
          style={itemStyle(count - 1)}
          data-at={END}
          onFocus={onSceneFocus}
        >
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
          tabIndex={-1}
          className="story-fx label absolute bottom-5 right-5 border border-white/30 bg-ink/50 px-3 py-2 text-white/85 backdrop-blur-sm"
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          {skipLabel} ↓
        </button>
      </div>
    </div>
  );
}
