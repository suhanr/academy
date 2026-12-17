import type { CSSProperties, ReactNode } from "react";

/**
 * Line drawings for the eight profession cards, one small scene each, white on the card's
 * colour with sky-blue accents. One or two parts of every scene move in a slow loop.
 */

const SKY = "#6ea6f6";
const line = { stroke: "#fff", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const soft = "rgba(255,255,255,.08)";
const v = (vars: Record<string, string>) => vars as CSSProperties;

function Lines({ x, y, w, n, gap = 10, o = 0.55 }: { x: number; y: number; w: number[] | number; n: number; gap?: number; o?: number }) {
  return (
    <g stroke="#fff" strokeOpacity={o} strokeWidth="2" strokeLinecap="round">
      {Array.from({ length: n }, (_, i) => {
        const len = Array.isArray(w) ? w[i % w.length]! : w;
        return <line key={i} x1={x} y1={y + i * gap} x2={x + len} y2={y + i * gap} />;
      })}
    </g>
  );
}

// 1. Students: notes turn into practice-question cards.
function Student() {
  return (
    <>
      <path d="M50 178 Q105 158 160 176 L160 214 Q105 196 50 216 Z" fill={soft} {...line} />
      <path d="M160 176 Q215 158 270 178 L270 216 Q215 196 160 214 Z" fill={soft} {...line} />
      <Lines x={68} y={186} w={[70, 56]} n={2} gap={9} o={0.4} />
      <Lines x={182} y={186} w={[70, 50]} n={2} gap={9} o={0.4} />
      {[
        { x: 78, y: 62, r: -10, d: "0s" },
        { x: 138, y: 34, r: 3, d: "-2s" },
        { x: 198, y: 60, r: 12, d: "-4s" },
      ].map((c, i) => (
        <g key={i} className="m-float" style={v({ "--dur": "7s", "--delay": c.d })}>
          <g transform={`translate(${c.x} ${c.y}) rotate(${c.r} 22 30)`}>
            <rect width="46" height="60" rx="3" fill={i === 1 ? SKY : soft} {...line} />
            <text x="23" y="40" textAnchor="middle" fontSize="28" fill={i === 1 ? "#010916" : "#fff"} fontFamily="var(--font-display)">?</text>
          </g>
        </g>
      ))}
      <path d="M160 170 L160 128" {...line} strokeOpacity=".5" pathLength={100} className="m-flow" />
    </>
  );
}

// 2. Office workers: a long email thread folds into one summary.
function Office() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} className="m-float" style={v({ "--dur": "6s", "--delay": `${-i * 1.2}s` })}>
          <g transform={`translate(${40 + i * 12} ${60 + i * 34})`}>
            <rect width="88" height="54" rx="3" fill={soft} {...line} />
            <path d="M2 4 L44 32 L86 4" {...line} />
          </g>
        </g>
      ))}
      <path d="M150 128 C175 128 175 110 200 110" {...line} stroke={SKY} pathLength={100} className="m-flow" style={v({ "--dur": "4s" })} />
      <g transform="translate(204 52)">
        <rect width="86" height="124" rx="3" fill="#fff" fillOpacity=".95" />
        <rect x="12" y="14" width="40" height="8" rx="2" fill={SKY} />
        <g stroke="#010916" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round">
          {[38, 52, 66, 80].map((y, i) => (
            <line key={y} x1="12" y1={y} x2={i === 3 ? 48 : 72} y2={y} className="m-shimmer" style={v({ "--delay": `${-i * 0.8}s` })} />
          ))}
        </g>
        <circle cx="70" cy="104" r="8" fill={SKY} className="m-pulse" />
      </g>
    </>
  );
}

// 3. Civil servants: a formal letter and a slowly turning seal.
function Gov() {
  return (
    <>
      <path d="M70 30 H186 L210 54 V214 H70 Z" fill={soft} {...line} />
      <path d="M186 30 V54 H210" {...line} />
      <Lines x={90} y={74} w={[96, 80, 96, 60]} n={4} gap={14} />
      <Lines x={90} y={142} w={[96, 70]} n={2} gap={14} o={0.35} />
      <g transform="translate(212 176)">
        <g className="m-spin" style={v({ "--dur": "40s" })}>
          <circle r="34" fill="none" stroke={SKY} strokeWidth="2" strokeDasharray="4 6" />
        </g>
        <circle r="24" fill={SKY} />
        <path d="M-10 0 L-3 7 L11 -8" fill="none" stroke="#010916" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="m-float" style={v({ "--dur": "8s" })} transform="translate(30 -6)">
        <path d="M244 40 L262 58 L200 120 L180 126 L186 106 Z" fill={soft} {...line} />
        <path d="M232 52 L250 70" {...line} />
      </g>
    </>
  );
}

// 4. Bankers: figures rise while a lens finds the risk.
function Bank() {
  const bars = [62, 96, 78, 120, 104];
  return (
    <>
      <path d="M40 210 H280" {...line} strokeOpacity=".5" />
      {bars.map((h, i) => (
        <rect key={i} x={56 + i * 40} y={210 - h} width="24" height={h} fill={i === 3 ? SKY : "rgba(255,255,255,.22)"} className="m-grow" style={v({ "--dur": "8s", "--delay": `${-i * 1.1}s` })} />
      ))}
      <path d="M68 140 L108 108 L148 124 L188 82 L228 96" {...line} strokeOpacity=".35" />
      <path d="M68 140 L108 108 L148 124 L188 82 L228 96" {...line} stroke={SKY} pathLength={100} className="m-flow" style={v({ "--dur": "8s" })} />
      <g className="m-float" style={v({ "--dur": "7s" })}>
        <circle cx="236" cy="70" r="30" fill="rgba(1,9,22,.35)" {...line} />
        <path d="M257 91 L282 116" {...line} strokeWidth="5" />
        <path d="M236 54 L250 80 H222 Z" fill="none" stroke="#ffd36b" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M236 63 V71" stroke="#ffd36b" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </>
  );
}

// 5. BCS candidates: a weekly routine and a clock that keeps turning.
function Bcs() {
  const filled = [1, 4, 7, 9, 12, 14, 17];
  return (
    <>
      <rect x="40" y="46" width="160" height="150" rx="4" fill={soft} {...line} />
      <path d="M40 76 H200" {...line} />
      <path d="M72 36 V56 M168 36 V56" {...line} />
      {Array.from({ length: 20 }, (_, i) => (
        <rect key={i} x={50 + (i % 5) * 29} y={86 + Math.floor(i / 5) * 26} width="22" height="18" rx="2" fill={filled.includes(i) ? SKY : "rgba(255,255,255,.12)"} className={filled.includes(i) ? "m-twinkle" : undefined} style={v({ "--dur": "5s", "--delay": `${-i * 0.4}s` })} />
      ))}
      <g transform="translate(236 140)">
        <circle r="48" fill="rgba(1,9,22,.35)" {...line} />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1="0" y1="-40" x2="0" y2="-35" stroke="#fff" strokeOpacity=".6" strokeWidth="2" transform={`rotate(${i * 30})`} />
        ))}
        <g className="m-spin" style={v({ "--dur": "12s" })}>
          <circle r="32" fill="none" />
          <line x1="0" y1="0" x2="0" y2="-32" stroke={SKY} strokeWidth="3" strokeLinecap="round" />
        </g>
        <g className="m-spin" style={v({ "--dur": "144s" })}>
          <circle r="22" fill="none" />
          <line x1="0" y1="0" x2="16" y2="0" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        <circle r="4" fill="#fff" />
      </g>
    </>
  );
}

// 6. Doctors: a clear note for the patient and a steady heartbeat.
function Med() {
  return (
    <>
      <rect x="70" y="40" width="130" height="172" rx="4" fill={soft} {...line} />
      <rect x="106" y="30" width="58" height="22" rx="4" fill={SKY} />
      <Lines x={90} y={78} w={[90, 70, 90, 50]} n={4} gap={16} />
      <path d="M30 170 H110 L122 146 L136 196 L150 128 L164 186 L174 170 H290" {...line} stroke="#fff" strokeOpacity=".35" strokeWidth="3" />
      <path d="M30 170 H110 L122 146 L136 196 L150 128 L164 186 L174 170 H290" {...line} stroke={SKY} strokeWidth="3" pathLength={100} className="m-flow" style={v({ "--dur": "3.5s" })} />
      <g transform="translate(244 100)">
        <path className="m-pulse" style={v({ "--dur": "1.6s" })} d="M0 18 C-26 0 -22 -22 -8 -22 C-2 -22 0 -16 0 -14 C0 -16 2 -22 8 -22 C22 -22 26 0 0 18 Z" fill="#fff" />
      </g>
    </>
  );
}

// 7. Researchers: papers under a lens become an outline.
function Research() {
  const nodes: Array<[number, number]> = [[214, 52], [190, 110], [250, 110], [176, 168], [214, 168], [270, 168]];
  return (
    <>
      {[0, 1, 2].map((i) => (
        <rect key={i} x={40 + i * 14} y={64 - i * 12} width="96" height="124" rx="3" fill={i === 2 ? "rgba(255,255,255,.14)" : soft} {...line} strokeOpacity={0.5 + i * 0.25} />
      ))}
      <Lines x={82} y={76} w={[70, 56, 70, 40, 62]} n={5} gap={14} o={0.5} />
      <g className="m-float" style={v({ "--dur": "8s" })}>
        <circle cx="118" cy="150" r="28" fill="rgba(110,166,246,.18)" {...line} />
        <path d="M138 170 L162 194" {...line} strokeWidth="5" />
      </g>
      <g stroke={SKY} strokeWidth="2" strokeLinecap="round">
        {[[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]].map(([a, b], i) => (
          <line key={i} x1={nodes[a]![0]} y1={nodes[a]![1]} x2={nodes[b]![0]} y2={nodes[b]![1]} pathLength={100} className="m-flow" style={v({ "--dur": "5s", animationDelay: `${-i}s` })} />
        ))}
      </g>
      {nodes.map(([x, y], i) => (
        <rect key={i} x={x - 16} y={y - 9} width="32" height="18" rx="3" fill={i === 0 ? SKY : "#fff"} className="m-twinkle" style={v({ "--dur": "4.5s", "--delay": `${-i * 0.7}s` })} />
      ))}
    </>
  );
}

// 8. Entrepreneurs: a shop front and replies to customers.
function Shop() {
  return (
    <>
      <path d="M40 110 H200 V212 H40 Z" fill={soft} {...line} />
      <path d="M32 82 H208 L200 110 H40 Z" fill={SKY} />
      <path d="M40 110 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0" fill="#fff" fillOpacity=".9" />
      <rect x="62" y="140" width="50" height="72" fill="none" {...line} />
      <rect x="128" y="140" width="52" height="40" fill="rgba(255,255,255,.18)" {...line} />
      <g className="m-float" style={v({ "--dur": "7s" })}>
        <path d="M214 40 H290 a6 6 0 0 1 6 6 V80 a6 6 0 0 1 -6 6 H236 L222 98 V86 H214 a6 6 0 0 1 -6 -6 V46 a6 6 0 0 1 6 -6 Z" fill="#fff" />
        {[234, 252, 270].map((cx, i) => (
          <circle key={cx} cx={cx} cy="63" r="5" fill="#010916" className="m-twinkle" style={v({ "--dur": "1.6s", "--delay": `${i * 0.25}s` })} />
        ))}
      </g>
      <g className="m-float" style={v({ "--dur": "8s", "--delay": "-3s" })}>
        <path d="M226 116 H290 a6 6 0 0 1 6 6 V146 a6 6 0 0 1 -6 6 H284 V162 L272 152 H226 a6 6 0 0 1 -6 -6 V122 a6 6 0 0 1 6 -6 Z" fill={SKY} />
        <Lines x={234} y={128} w={[44, 30]} n={2} gap={12} o={0.9} />
      </g>
    </>
  );
}

const SCENES: Array<() => ReactNode> = [Student, Office, Gov, Bank, Bcs, Med, Research, Shop];

export function ProfessionArt({ index, className = "" }: { index: number; className?: string }) {
  const Scene = SCENES[index % SCENES.length]!;
  return (
    <svg viewBox="0 0 320 240" fill="none" className={className} aria-hidden="true" focusable="false">
      <Scene />
    </svg>
  );
}
