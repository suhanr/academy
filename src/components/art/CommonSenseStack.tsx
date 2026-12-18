import type { CSSProperties } from "react";

/**
 * The hero's picture for "build common sense first, then put AI to work": three floating slabs,
 * built from the bottom up, in the order of the headline.
 *   1. common sense (the base, lights first), 2. how AI thinks (language, logic, response),
 *   3. AI tools (last: its answer appears only once the two below are in place).
 * A pulse climbs from each lit slab to the next. Everything is SVG moved with CSS only; one
 * 16 s loop. Un-animated (reduced motion) it shows the finished tower, every slab lit.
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
  { key: "base", cy: 505, w: 225, d: 74, h: 30, size: 27, lit: "hs-a" },
  { key: "mid", cy: 345, w: 182, d: 60, h: 24, size: 20, lit: "hs-b" },
  { key: "top", cy: 215, w: 140, d: 46, h: 20, size: 17, lit: "hs-c" },
] as const;

function faces(cy: number, w: number, d: number, h: number) {
  return {
    top: `${CX},${cy - d} ${CX + w},${cy} ${CX},${cy + d} ${CX - w},${cy}`,
    left: `${CX - w},${cy} ${CX},${cy + d} ${CX},${cy + d + h} ${CX - w},${cy + h}`,
    right: `${CX},${cy + d} ${CX + w},${cy} ${CX + w},${cy + h} ${CX},${cy + d + h}`,
  };
}

const style = (v: Record<string, string>) => v as CSSProperties;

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
      <g transform={`translate(${CX} ${SLABS[0].cy})`}>
        {[0, 2].map((delay) => (
          <ellipse key={delay} rx={SLABS[0].w} ry={SLABS[0].d} fill="none" stroke="#bcd8ff" strokeWidth="2" className="hs-ripple" style={style({ "--delay": `${-delay}s` })} />
        ))}
      </g>

      {SLABS.map((s, i) => {
        const f = faces(s.cy, s.w, s.d, s.h);
        const prev = SLABS[i - 1];
        return (
          <g key={s.key}>
            {/* Beam up from the slab below, with pulses climbing it */}
            {prev ? (
              <g className={i === 1 ? "hs-ab" : "hs-bc"}>
                <rect x={CX - 5} y={s.cy + s.h} width="10" height={prev.cy - 26 - s.cy - s.h} fill={`url(#${p}-beam)`} opacity=".7" />
                {[0, 1].map((k) => (
                  <circle key={k} cx={CX} cy={prev.cy - 26} r="4.5" fill="#fff" className="hs-climb" style={style({ "--rise": `${-(prev.cy - 26 - s.cy - s.h)}px`, "--delay": `${-k * 1.3}s` })} />
                ))}
              </g>
            ) : null}

            <g className={s.key === "top" ? "m-float" : undefined} style={s.key === "top" ? style({ "--dur": "7s" }) : undefined}>
              {/* Unbuilt: a dashed outline and a dim label */}
              <g fill="#fff" fillOpacity=".04" stroke="#fff" strokeOpacity=".4" strokeWidth="1.5" strokeDasharray="5 7">
                <polygon points={f.left} />
                <polygon points={f.right} />
                <polygon points={f.top} />
              </g>
              <text x={CX} y={s.cy + s.size * 0.34} textAnchor="middle" fontSize={s.size} fontWeight="600" fill="#fff" fillOpacity=".55">
                {text[s.key]}
              </text>

              {/* Built: solid faces, a light top and a dark label */}
              <g className={s.lit}>
                <ellipse cx={CX} cy={s.cy + s.h} rx={s.w * 1.15} ry={s.d * 1.1} fill={`url(#${p}-glow)`} />
                <polygon points={f.left} fill={`url(#${p}-left)`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinejoin="round" />
                <polygon points={f.right} fill={`url(#${p}-right)`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinejoin="round" />
                <polygon points={f.top} fill={`url(#${p}-top)`} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
                <text x={CX} y={s.cy + s.size * 0.34} textAnchor="middle" fontSize={s.size} fontWeight="700" fill="#06204a">
                  {text[s.key]}
                </text>
              </g>
            </g>
          </g>
        );
      })}

      {/* "Before": step 1 beside the base */}
      <g fill="#fff" textAnchor="end">
        <text x={CX - SLABS[0].w - 18} y={SLABS[0].cy - 4} fontSize="14" fillOpacity=".65" letterSpacing="2">
          {labels.n1}
        </text>
        <text x={CX - SLABS[0].w - 18} y={SLABS[0].cy + 24} fontSize="26" fontWeight="700">
          {labels.step1}
        </text>
        <line x1={CX - SLABS[0].w - 10} y1={SLABS[0].cy + 8} x2={CX - SLABS[0].w + 12} y2={SLABS[0].cy + 8} stroke="#fff" strokeOpacity=".6" />
        {/* "Then": step 2 beside the tools slab */}
        <text x={CX - SLABS[2].w - 18} y={SLABS[2].cy - 4} fontSize="14" fillOpacity=".65" letterSpacing="2">
          {labels.n2}
        </text>
        <text x={CX - SLABS[2].w - 18} y={SLABS[2].cy + 24} fontSize="26" fontWeight="700" className="hs-c">
          {labels.step2}
        </text>
        <line x1={CX - SLABS[2].w - 10} y1={SLABS[2].cy + 8} x2={CX - SLABS[2].w + 12} y2={SLABS[2].cy + 8} stroke="#fff" strokeOpacity=".6" />
      </g>

      {/* What "thinking like AI" means: language, logic, response */}
      <g className="hs-b" textAnchor="end">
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

      {/* The answer, once everything under it is in place */}
      <g className="hs-c">
        <g className="m-float" style={style({ "--dur": "7s" })}>
          <rect x={CX - 76} y="82" width="152" height="62" rx="12" fill="#fff" fillOpacity=".14" stroke="#fff" strokeOpacity=".45" />
          <path d={`M${CX - 10} 144 L${CX} 158 L${CX + 10} 144`} fill="#fff" fillOpacity=".14" stroke="#fff" strokeOpacity=".45" />
          {[104, 80, 56].map((w, k) => (
            <rect key={w} x={CX - 60} y={96 + k * 15} width={w} height="6" rx="3" fill="#fff" className="m-shimmer" style={style({ "--delay": `${-k * 0.9}s` })} />
          ))}
        </g>
      </g>
    </>
  );
}

export function CommonSenseStack({ labels, variant, idPrefix }: { labels: StackLabels; variant: "wide" | "inline"; idPrefix: string }) {
  if (variant === "wide") {
    return (
      <svg aria-hidden="true" viewBox="-190 -50 1250 1000" preserveAspectRatio="xMaxYMid meet" className="absolute inset-0 h-full w-full" fill="none">
        <Drawing labels={labels} p={idPrefix} />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="355 70 610 560" preserveAspectRatio="xMidYMid meet" className="mx-auto block h-auto w-full max-w-[560px]" fill="none">
      <Drawing labels={labels} p={idPrefix} />
    </svg>
  );
}
