import type { CSSProperties } from "react";

/**
 * Motion for the whole hero, drawn behind the text: drifting dots, columns of falling 0s and 1s and two
 * turning rings.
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

export function HeroField() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Two slow rings: one behind the text, one at the far side */}
      <div className="m-spin absolute -left-[14%] top-[10%] aspect-square w-[min(60rem,90%)] rounded-full border border-dashed border-white/15" style={css({ "--dur": "45s" })} />
      <div className="m-spin-rev absolute -right-[10%] top-[42%] aspect-square w-[min(34rem,70%)] rounded-full border border-white/10" style={css({ "--dur": "32s" })} />

      {/* A soft band of light crossing now and then */}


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

    </div>
  );
}
