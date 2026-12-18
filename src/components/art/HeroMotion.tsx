/**
 * The hero's motion graphic, drawn in SVG and moved with CSS only (no video file, no script):
 * drifting light, a tilted orbit system, a small neural constellation whose links carry
 * signals, slow data waves and rising sparks. Every loop is long and eased so it reads as
 * calm background motion. The reduced-motion rule in globals.css stops all of it.
 */

import type { ReactNode } from "react";

const SKY = "#6ea6f6";

// A wave drawn from x=-500 to 1500 so a 500px slide loops without a seam.
function wave(y: number, amp: number, period = 250): string {
  let d = `M-500 ${y}`;
  for (let x = -500; x < 1500; x += period) {
    d += ` Q${x + period / 4} ${y - amp} ${x + period / 2} ${y} T${x + period} ${y}`;
  }
  return d;
}

// Constellation nodes (x, y) and the links between them, placed to the right of the headline.
const NODES: Array<[number, number]> = [
  [520, 170], [640, 120], [760, 190], [880, 140], [590, 280], [720, 300], [850, 270],
  [950, 330], [640, 420], [790, 430], [900, 470], [560, 520], [700, 560], [860, 590],
];
const LINKS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [2, 5], [4, 5], [5, 6], [3, 6], [6, 7],
  [4, 8], [5, 8], [5, 9], [6, 9], [9, 10], [7, 10], [8, 11], [8, 12], [9, 12], [12, 13], [10, 13],
];

// Sparks: fixed positions so server and client render the same markup.
const SPARKS = Array.from({ length: 16 }, (_, i) => ({
  x: 300 + ((i * 263) % 680),
  y: 560 + ((i * 97) % 200),
  r: 1.4 + (i % 3) * 0.8,
  dur: 10 + (i % 5) * 2.5,
  delay: -((i * 1.7) % 12),
}));

/** `calm` is the hero: only the drifting light, dots, waves and sparks; `children` (the picture) are drawn on top. */
export function HeroMotion({ prompt, promptLabel, mini = false, calm = false, children }: { prompt?: string; promptLabel?: string; mini?: boolean; calm?: boolean; children?: ReactNode }) {
  // The hero runs about twice as fast as the small posters.
  const f = calm ? 0.45 : 1;
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[linear-gradient(160deg,#0f66d6_0%,#0a3e8a_55%,#06204a_100%)]">
      {/* Drifting light */}
      <div className={`${calm ? "" : "m-aurora"} absolute -right-[10%] -top-[20%] h-[80%] w-[70%] rounded-full bg-[radial-gradient(closest-side,rgba(110,166,246,.55),transparent)]` } style={{ "--dur": `${26 * f}s` } as React.CSSProperties} />
      <div className={`${calm ? "" : "m-aurora"} absolute bottom-[-25%] left-[20%] h-[75%] w-[65%] rounded-full bg-[radial-gradient(closest-side,rgba(46,94,240,.55),transparent)]` } style={{ "--dur": `${32 * f}s`, animationDelay: "-9s" } as React.CSSProperties} />
      <div className={`${calm ? "" : "m-aurora"} absolute right-[15%] top-[30%] h-[45%] w-[40%] rounded-full bg-[radial-gradient(closest-side,rgba(227,236,251,.22),transparent)]` } style={{ "--dur": `${24 * f}s`, animationDelay: "-15s" } as React.CSSProperties} />

      <svg viewBox="0 0 1000 800" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" fill="none">
        <defs>
          <radialGradient id="hm-glow">
            <stop offset="0" stopColor="#fff" stopOpacity=".9" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hm-line" x1="0" x2="1">
            <stop offset="0" stopColor={SKY} stopOpacity="0" />
            <stop offset=".5" stopColor={SKY} stopOpacity=".7" />
            <stop offset="1" stopColor="#fff" stopOpacity=".15" />
          </linearGradient>
          <pattern id="hm-dots" width="32" height="32" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#fff" fillOpacity=".12" />
          </pattern>
        </defs>

        <rect width="1000" height="800" fill="url(#hm-dots)" />

        {/* Orbit system, tilted like a disc seen from the side */}
        {!calm ? (
        <g transform="translate(660 380) rotate(-16) scale(1 .42)">
          {[
            { r: 380, dur: "140s", nodes: [0, 140, 250], rev: false },
            { r: 280, dur: "100s", nodes: [60, 200], rev: true },
            { r: 180, dur: "70s", nodes: [30, 210, 300], rev: false },
          ].map((o) => (
            <g key={o.r} className={o.rev ? "m-spin-rev" : "m-spin"} style={{ "--dur": o.dur } as React.CSSProperties}>
              <circle r={o.r} stroke="#fff" strokeOpacity=".16" strokeWidth="1.5" />
              {o.nodes.map((deg) => {
                const a = (deg * Math.PI) / 180;
                return (
                  <g key={deg} transform={`translate(${(o.r * Math.cos(a)).toFixed(1)} ${(o.r * Math.sin(a)).toFixed(1)})`}>
                    <circle r="22" fill="url(#hm-glow)" opacity=".5" />
                    <circle r="5" fill="#fff" />
                  </g>
                );
              })}
            </g>
          ))}
        </g>
        ) : null}
        {/* The core: a soft pulse where the orbits meet */}
        {!calm ? (
        <g transform="translate(660 380)">
          <circle r="120" fill="url(#hm-glow)" opacity=".22" className="m-pulse" style={{ "--dur": "8s" } as React.CSSProperties} />
          <circle r="7" fill="#fff" />
        </g>
        ) : null}

        {/* Neural constellation: links carry signals, nodes breathe */}
        {!mini && !calm ? (
          <g>
            {LINKS.map(([a, b], i) => {
              const [x1, y1] = NODES[a]!;
              const [x2, y2] = NODES[b]!;
              return (
                <g key={i}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff" strokeOpacity=".12" />
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={SKY} strokeOpacity=".8" strokeWidth="1.5" pathLength={100} className="m-flow" style={{ "--dur": `${5 + (i % 4) * 1.5}s`, animationDelay: `${-i * 0.7}s` } as React.CSSProperties} />
                </g>
              );
            })}
            {NODES.map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                <circle r="14" fill="url(#hm-glow)" className="m-twinkle" style={{ "--dur": `${3.5 + (i % 4)}s`, "--delay": `${-i * 0.6}s` } as React.CSSProperties} />
                <circle r="3" fill="#fff" />
              </g>
            ))}
          </g>
        ) : null}

        {/* Data waves along the bottom */}
        {[
          { y: 610, amp: 26, dur: "22s", o: 0.9 },
          { y: 640, amp: 18, dur: "30s", o: 0.6 },
          { y: 670, amp: 32, dur: "38s", o: 0.45 },
          { y: 700, amp: 14, dur: "26s", o: 0.3 },
        ].map((w) => (
          <path key={w.y} d={wave(w.y, w.amp)} stroke="url(#hm-line)" strokeWidth="1.5" opacity={w.o} className="m-wave" style={{ "--dur": `${parseFloat(w.dur) * f}s` } as React.CSSProperties} />
        ))}

        {/* Rising sparks */}
        {SPARKS.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#fff" className="m-rise" style={{ "--dur": `${p.dur * f}s`, "--delay": `${p.delay * f}s` } as React.CSSProperties} />
        ))}
      </svg>

      {children}

      {/* A prompt being typed, and the answer arriving under it */}
      {!mini && !calm && prompt ? (
        <div className="absolute bottom-[30%] right-[8%] hidden w-[min(78%,400px)] space-y-3 dt:block">
          <div className="m-float bg-white p-5 text-slate-950 shadow-[0_30px_60px_rgba(1,9,22,.35)]" style={{ "--dur": "9s" } as React.CSSProperties}>
            <span className="label block text-brand-600">{promptLabel}</span>
            <span className="mt-2 block text-lg leading-snug">
              <span className="typed caret">{prompt}</span>
            </span>
          </div>
          <div className="m-appear ml-10 bg-white/12 p-4 ring-1 ring-white/25 backdrop-blur-md" style={{ "--delay": "2.8s" } as React.CSSProperties}>
            <div className="flex items-center gap-2">
              <span className="m-pulse h-2.5 w-2.5 rounded-full bg-sky" />
              <span className="h-1.5 w-16 rounded-full bg-white/50" />
            </div>
            <div className="mt-3 space-y-2">
              {[100, 86, 64].map((w, i) => (
                <span key={w} className="m-shimmer block h-1.5 rounded-full bg-white/70" style={{ width: `${w}%`, "--delay": `${-i * 0.9}s` } as React.CSSProperties} />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
