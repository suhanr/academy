import type { CSSProperties } from "react";

/**
 * Stand-in portrait for the instructor until a photo is uploaded: a trainer at a board,
 * pointing at a small network whose links carry signals. Drawn in line, slow loops only.
 */
const SKY = "#6ea6f6";
const line = { stroke: "#fff", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const v = (vars: Record<string, string>) => vars as CSSProperties;

const NODES: Array<[number, number]> = [[150, 110], [230, 80], [300, 130], [190, 190], [270, 210], [330, 70]];
const LINKS: Array<[number, number]> = [[0, 1], [1, 2], [0, 3], [3, 4], [2, 4], [1, 5], [1, 3]];

export function TeacherArt({ initial }: { initial: string }) {
  return (
    <svg viewBox="0 0 360 480" fill="none" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="ta-glow">
          <stop offset="0" stopColor="#fff" stopOpacity=".35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="250" cy="120" r="170" fill="url(#ta-glow)" className="m-pulse" style={v({ "--dur": "9s" })} />
      {/* The board */}
      <rect x="110" y="40" width="240" height="220" rx="6" fill="rgba(1,9,22,.28)" {...line} strokeOpacity=".7" />
      {LINKS.map(([a, b], i) => (
        <g key={i}>
          <line x1={NODES[a]![0]} y1={NODES[a]![1]} x2={NODES[b]![0]} y2={NODES[b]![1]} stroke="#fff" strokeOpacity=".25" strokeWidth="2" />
          <line x1={NODES[a]![0]} y1={NODES[a]![1]} x2={NODES[b]![0]} y2={NODES[b]![1]} stroke={SKY} strokeWidth="2.5" pathLength={100} className="m-flow" style={v({ "--dur": `${4 + (i % 3)}s`, animationDelay: `${-i * 0.8}s` })} />
        </g>
      ))}
      {NODES.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 1 ? 12 : 8} fill={i === 1 ? SKY : "#fff"} className="m-twinkle" style={v({ "--dur": "4s", "--delay": `${-i * 0.6}s` })} />
      ))}
      {/* The trainer: head, shoulders, an arm pointing at the board */}
      <g className="m-float" style={v({ "--dur": "9s" })}>
        <circle cx="110" cy="300" r="46" fill="#fff" />
        <text x="110" y="318" textAnchor="middle" fontSize="48" fill="#0d6adc" fontFamily="var(--font-display)">
          {initial}
        </text>
        <path d="M20 480 C20 400 60 362 110 362 C160 362 200 400 200 480 Z" fill="#fff" fillOpacity=".95" />
        <path d="M170 392 L236 300" {...line} strokeWidth="14" stroke="#fff" />
        <path d="M236 300 L262 232" stroke={SKY} strokeWidth="4" strokeLinecap="round" />
        <circle cx="262" cy="232" r="6" fill={SKY} className="m-pulse" />
      </g>
    </svg>
  );
}
