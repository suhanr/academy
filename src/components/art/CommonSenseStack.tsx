"use client";

import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode, type RefObject } from "react";

/**
 * The hero's picture for "build common sense first, then put AI to work": three floating slabs,
 * in the order of the headline.
 *   1. common sense (the base), 2. how AI thinks (language, logic, response), 3. AI tools.
 * The slabs are always solid (no outline-then-fill build-up). Like the hero text, the tower follows
 * the scroll: as it comes into view the pieces rise and fade in from the bottom up (base, thinking
 * layer, tools, answer), eased so a flick never jerks them. Scrolling back up takes them away again.
 * Ripples, climbing pulses and the floating top slab keep moving on their own. Only transform and
 * opacity change, written straight to the elements, so React does not re-render while scrolling.
 * With reduced motion (or before the script runs) the whole tower is shown.
 */
export type StackLabels = {
  base: string;
  mid: string;
  top: string;
  step1: string;
  step2: string;
  n1: string;
  n2: string;
  tags: [string, string, string];
};

const CX = 690;
const SLABS = [
  { key: "base", cy: 505, w: 225, d: 74, h: 30, size: 27 },
  { key: "mid", cy: 345, w: 182, d: 60, h: 24, size: 20 },
  { key: "top", cy: 215, w: 140, d: 46, h: 20, size: 17 },
] as const;

function faces(cy: number, w: number, d: number, h: number) {
  return {
    top: `${CX},${cy - d} ${CX + w},${cy} ${CX},${cy + d} ${CX - w},${cy}`,
    left: `${CX - w},${cy} ${CX},${cy + d} ${CX},${cy + d + h} ${CX - w},${cy + h}`,
    right: `${CX},${cy + d} ${CX + w},${cy} ${CX + w},${cy + h} ${CX},${cy + d + h}`,
  };
}

const style = (v: Record<string, string>) => v as CSSProperties;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (u: number) => 1 - Math.pow(1 - u, 3);
const RISE = 46; // how far a piece travels up while it appears, in drawing units
const EASE_RATE = 8; // how fast the picture catches up with the scroll (per second)

/** Wraps a piece of the drawing that appears between progress `from` and `to` (0..1). */
function Reveal({ from, to, children }: { from: number; to: number; children: ReactNode }) {
  return (
    <g data-reveal={`${from} ${to}`}>
      {children}
    </g>
  );
}

/** Scroll progress of the tower: 0 while it is still below the middle of the screen, 1 once it is fully up. */
function useScrollReveal(ref: RefObject<SVGSVGElement | null>, enabled: boolean) {
  useEffect(() => {
    const svg = ref.current;
    if (!svg || !enabled) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const parts = Array.from(svg.querySelectorAll<SVGGElement>("[data-reveal]")).map((el) => {
      const [a, b] = (el.dataset.reveal ?? "0 1").split(" ").map(Number);
      return { el, a, b };
    });
    let raf = 0;
    let last = 0;
    let target = 0;
    let cur = 0;
    const read = () => {
      const r = svg.getBoundingClientRect();
      const vh = window.innerHeight;
      target = clamp((vh * 0.65 - r.top) / (vh * 0.5)); // done once the tower sits in the middle of the screen
    };
    const render = () => {
      for (const { el, a, b } of parts) {
        const u = ease(clamp((cur - a) / (b - a)));
        el.style.opacity = u.toFixed(3);
        el.style.transform = `translate3d(0,${((1 - u) * RISE).toFixed(1)}px,0)`;
      }
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      cur += (target - cur) * (1 - Math.exp(-dt * EASE_RATE));
      if (Math.abs(target - cur) < 0.0008) {
        cur = target;
        render();
        raf = 0;
        last = 0;
        return;
      }
      render();
      raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      read();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    read();
    cur = target;
    render();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
    };
  }, [ref, enabled]);
}

// When each piece appears, along the tower's scroll progress.
const WHEN = {
  base: [0, 0.3],
  beam1: [0.24, 0.42],
  mid: [0.28, 0.54],
  beam2: [0.48, 0.64],
  top: [0.52, 0.8],
  answer: [0.78, 1],
} as const;

function Drawing({ labels, p }: { labels: StackLabels; p: string }) {
  const text: Record<(typeof SLABS)[number]["key"], string> = { base: labels.base, mid: labels.mid, top: labels.top };
  return (
    <>
      <defs>
        <linearGradient id={`${p}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#b7d4ff" />
        </linearGradient>
        <linearGradient id={`${p}-left`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b7cf0" />
          <stop offset="1" stopColor="#1a49a8" />
        </linearGradient>
        <linearGradient id={`${p}-right`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f63d8" />
          <stop offset="1" stopColor="#0b3a85" />
        </linearGradient>
        <radialGradient id={`${p}-glow`}>
          <stop offset="0" stopColor="#cfe3ff" stopOpacity=".55" />
          <stop offset="1" stopColor="#cfe3ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${p}-beam`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#bcd8ff" stopOpacity=".9" />
          <stop offset="1" stopColor="#bcd8ff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Ripples spreading from the base: the common sense being built up */}
      <Reveal from={WHEN.base[0]} to={WHEN.base[1]}>
        <g transform={`translate(${CX} ${SLABS[0].cy})`}>
          {[0, 2].map((delay) => (
            <ellipse key={delay} rx={SLABS[0].w} ry={SLABS[0].d} fill="none" stroke="#bcd8ff" strokeWidth="2" className="hs-ripple" style={style({ "--delay": `${-delay}s` })} />
          ))}
        </g>
      </Reveal>

      {SLABS.map((s, i) => {
        const f = faces(s.cy, s.w, s.d, s.h);
        const prev = SLABS[i - 1];
        return (
          <g key={s.key}>
            {/* Beam up from the slab below, with pulses climbing it */}
            {prev ? (
              <Reveal from={(i === 1 ? WHEN.beam1 : WHEN.beam2)[0]} to={(i === 1 ? WHEN.beam1 : WHEN.beam2)[1]}>
                <rect x={CX - 5} y={s.cy + s.h} width="10" height={prev.cy - 26 - s.cy - s.h} fill={`url(#${p}-beam)`} opacity=".7" />
                {[0, 1].map((k) => (
                  <circle key={k} cx={CX} cy={prev.cy - 26} r="4.5" fill="#fff" className="hs-climb" style={style({ "--rise": `${-(prev.cy - 26 - s.cy - s.h)}px`, "--delay": `${-k * 1.3}s` })} />
                ))}
              </Reveal>
            ) : null}

            <Reveal from={WHEN[s.key][0]} to={WHEN[s.key][1]}>
            <g className={s.key === "top" ? "m-float" : undefined} style={s.key === "top" ? style({ "--dur": "7s" }) : undefined}>
              {/* Solid faces, a light top and a dark label: always shown */}
              <g>
                <ellipse cx={CX} cy={s.cy + s.h} rx={s.w * 1.15} ry={s.d * 1.1} fill={`url(#${p}-glow)`} />
                <polygon points={f.left} fill={`url(#${p}-left)`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinejoin="round" />
                <polygon points={f.right} fill={`url(#${p}-right)`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinejoin="round" />
                <polygon points={f.top} fill={`url(#${p}-top)`} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
                <text x={CX} y={s.cy + s.size * 0.34} textAnchor="middle" fontSize={s.size} fontWeight="700" fill="#06204a">
                  {text[s.key]}
                </text>
              </g>
            </g>
            </Reveal>
          </g>
        );
      })}

      {/* "Before": step 1 beside the base */}
      <Reveal from={WHEN.base[0]} to={WHEN.base[1]}>
      <g fill="#fff" textAnchor="end">
        <text x={CX - SLABS[0].w - 18} y={SLABS[0].cy - 4} fontSize="14" fillOpacity=".65" letterSpacing="2">
          {labels.n1}
        </text>
        <text x={CX - SLABS[0].w - 18} y={SLABS[0].cy + 24} fontSize="26" fontWeight="700">
          {labels.step1}
        </text>
        <line x1={CX - SLABS[0].w - 10} y1={SLABS[0].cy + 8} x2={CX - SLABS[0].w + 12} y2={SLABS[0].cy + 8} stroke="#fff" strokeOpacity=".6" />
      </g>
      </Reveal>
      {/* "Then": step 2 beside the tools slab */}
      <Reveal from={WHEN.top[0]} to={WHEN.top[1]}>
      <g fill="#fff" textAnchor="end">
        <text x={CX - SLABS[2].w - 18} y={SLABS[2].cy - 4} fontSize="14" fillOpacity=".65" letterSpacing="2">
          {labels.n2}
        </text>
        <text x={CX - SLABS[2].w - 18} y={SLABS[2].cy + 24} fontSize="26" fontWeight="700">
          {labels.step2}
        </text>
        <line x1={CX - SLABS[2].w - 10} y1={SLABS[2].cy + 8} x2={CX - SLABS[2].w + 12} y2={SLABS[2].cy + 8} stroke="#fff" strokeOpacity=".6" />
      </g>
      </Reveal>

      {/* What "thinking like AI" means: language, logic, response */}
      <Reveal from={WHEN.mid[0]} to={WHEN.mid[1]}>
      <g textAnchor="end">
        {labels.tags.map((tag, k) => {
          const y = SLABS[1].cy - 34 + k * 34;
          return (
            <g key={tag}>
              <text x={CX - SLABS[1].w - 22} y={y + 6} fontSize="18" fontWeight="600" fill="#fff">
                {tag}
              </text>
              <circle cx={CX - SLABS[1].w - 10} cy={y} r="3.5" fill="#bcd8ff" />
            </g>
          );
        })}
      </g>
      </Reveal>

      {/* The answer, once everything under it is in place */}
      <Reveal from={WHEN.answer[0]} to={WHEN.answer[1]}>
        <g className="m-float" style={style({ "--dur": "7s" })}>
          <rect x={CX - 76} y="82" width="152" height="62" rx="12" fill="#fff" fillOpacity=".14" stroke="#fff" strokeOpacity=".45" />
          <path d={`M${CX - 10} 144 L${CX} 158 L${CX + 10} 144`} fill="#fff" fillOpacity=".14" stroke="#fff" strokeOpacity=".45" />
          {[104, 80, 56].map((w, k) => (
            <rect key={w} x={CX - 60} y={96 + k * 15} width={w} height="6" rx="3" fill="#fff" className="m-shimmer" style={style({ "--delay": `${-k * 0.9}s` })} />
          ))}
        </g>
      </Reveal>
    </>
  );
}

type Stack3D = ComponentType<{ labels: StackLabels; onReady: () => void; onFail: () => void }>;

export function CommonSenseStack({ labels, variant, idPrefix }: { labels: StackLabels; variant: "wide" | "inline"; idPrefix: string }) {
  const ref = useRef<SVGSVGElement>(null);
  // The flat drawing is the first picture. Where WebGL works and motion is allowed, the real 3D tower
  // (a separate, lazily loaded chunk) takes over once its first frame is ready; any failure keeps the drawing.
  const [Real, setReal] = useState<Stack3D | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const wants3d = variant === "inline";
  useEffect(() => {
    if (!wants3d || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true;
    import("@/components/art/CommonSenseStack3D")
      .then((m) => alive && setReal(() => m.default))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [wants3d]);
  const flat = !(ready && !failed);
  useScrollReveal(ref, flat);

  if (variant === "wide") {
    return (
      <svg ref={ref} aria-hidden="true" viewBox="372 72 556 580" preserveAspectRatio="xMidYMid meet" className="h-full w-full" fill="none">
        <Drawing labels={labels} p={idPrefix} />
      </svg>
    );
  }
  return (
    <div className="relative mx-auto aspect-[610/560] h-[min(calc(100svh-8.5rem),640px)] max-w-full">
      {flat ? (
        <svg ref={ref} aria-hidden="true" viewBox="355 70 610 560" preserveAspectRatio="xMidYMid meet" className="block h-full w-full" fill="none">
          <Drawing labels={labels} p={idPrefix} />
        </svg>
      ) : null}
      {Real && !failed ? <Real labels={labels} onReady={() => setReady(true)} onFail={() => setFailed(true)} /> : null}
    </div>
  );
}
