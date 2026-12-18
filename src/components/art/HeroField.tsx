import type { CSSProperties } from "react";

/**
 * Motion for the whole hero, drawn behind the text: drifting dots, light streaks crossing the
 * screen, columns of falling 0s and 1s, floating word chips (the words of the headline's idea:
 * prompt, language, logic, response, pattern, data), a slow light sweep and two turning rings.
 * Plain HTML and CSS only (no script). Everything is faint and mostly in the dark parts, so the
 * text stays the focus. Positions are fixed numbers so server and client render the same markup.
 */
const css = (v: Record<string, string>) => v as CSSProperties;

const DOTS = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  top: (i * 53 + 7) % 100,
  size: 2 + (i % 3),
  dx: ((i * 7) % 5 - 2) * 14,
  dy: -(14 + ((i * 11) % 5) * 9),
  dur: 3.5 + (i % 5) * 1.1,
  delay: -((i * 1.3) % 7),
}));

const STREAKS = [
  { top: 14, dur: 4.2, delay: 0 },
  { top: 27, dur: 5.6, delay: -2.1 },
  { top: 41, dur: 3.8, delay: -1 },
  { top: 56, dur: 6.2, delay: -3.4 },
  { top: 68, dur: 4.6, delay: -0.6 },
  { top: 80, dur: 5.2, delay: -2.8 },
  { top: 91, dur: 4, delay: -1.7 },
];

const BITS = "0 1 1 0 1 0 0 1 1 0 1 0 1 1 0 0 1 0 1 1 0 1 0 0 1 0 1 1 0 1";
const COLUMNS = [
  { left: 6, dur: 9, delay: -2, mobile: true },
  { left: 19, dur: 12, delay: -7, mobile: false },
  { left: 33, dur: 10, delay: -4, mobile: true },
  { left: 47, dur: 13, delay: -9, mobile: false },
  { left: 61, dur: 9.5, delay: -1, mobile: true },
  { left: 74, dur: 11, delay: -6, mobile: false },
  { left: 90, dur: 10.5, delay: -3, mobile: true },
];

const CHIPS = [
  { key: 0, left: 8, top: 17, dx: 14, dur: 5.5, delay: 0, mobile: true },
  { key: 1, left: 47, top: 9, dx: -12, dur: 6.5, delay: -2, mobile: false },
  { key: 2, left: 30, top: 58, dx: 16, dur: 6, delay: -4, mobile: true },
  { key: 3, left: 3, top: 64, dx: 10, dur: 7, delay: -1, mobile: false },
  { key: 4, left: 40, top: 46, dx: -14, dur: 5, delay: -3, mobile: false },
  { key: 5, left: 70, top: 76, dx: 12, dur: 6.2, delay: -5, mobile: true },
] as const;

export function HeroField({ words }: { words: [string, string, string, string, string, string] }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Two slow rings: one behind the text, one at the far side */}
      <div className="m-spin absolute -left-[14%] top-[10%] aspect-square w-[min(60rem,90%)] rounded-full border border-dashed border-white/15" style={css({ "--dur": "45s" })} />
      <div className="m-spin-rev absolute -right-[10%] top-[42%] aspect-square w-[min(34rem,70%)] rounded-full border border-white/10" style={css({ "--dur": "32s" })} />

      {/* A soft band of light crossing now and then */}
      <div className="hf-sweep absolute inset-y-0 left-0 w-[16%] bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.07),transparent)]" style={css({ "--dur": "8s" })} />

      {/* Light streaks crossing the hero */}
      {STREAKS.map((s) => (
        <span key={s.top} className="hf-streak absolute -left-[22%] h-px w-[22%] bg-[linear-gradient(90deg,transparent,rgb(188_216_255/0.85),transparent)]" style={css({ top: `${s.top}%`, "--dur": `${s.dur}s`, "--delay": `${s.delay}s` })} />
      ))}

      {/* Binary rain */}
      {COLUMNS.map((c) => (
        <span
          key={c.left}
          className={`hf-fall absolute -top-full font-mono text-[11px] leading-[1.7] tracking-[0.35em] text-white/[0.16] [text-orientation:upright] [writing-mode:vertical-rl] ${c.mobile ? "" : "hidden tb:block"}`}
          style={css({ left: `${c.left}%`, "--dur": `${c.dur}s`, "--delay": `${c.delay}s` })}
        >
          {BITS}
        </span>
      ))}

      {/* Dots drifting and twinkling */}
      {DOTS.map((d, i) => (
        <span
          key={i}
          className="hf-drift absolute rounded-full bg-white/50"
          style={css({ left: `${d.left}%`, top: `${d.top}%`, width: `${d.size}px`, height: `${d.size}px`, "--dx": `${d.dx}px`, "--dy": `${d.dy}px`, "--dur": `${d.dur}s`, "--delay": `${d.delay}s` })}
        />
      ))}

      {/* Word chips floating around, some right behind the text */}
      {CHIPS.map((c) => (
        <span
          key={c.key}
          className={`hf-chip absolute rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[13px] text-white/45 blur-[0.6px] ${c.mobile ? "" : "hidden tb:block"}`}
          style={css({ left: `${c.left}%`, top: `${c.top}%`, "--dx": `${c.dx}px`, "--dur": `${c.dur}s`, "--delay": `${c.delay}s` })}
        >
          {words[c.key]}
        </span>
      ))}
    </div>
  );
}
