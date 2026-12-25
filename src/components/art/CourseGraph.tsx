"use client";

/** The boxes of the home page's graph, in the order the modules of a course fill them. */
export const GRAPH_NODES = ["base", "lang", "logic", "resp", "mid", "prompt", "verify", "tools"] as const;
export type NodeId = (typeof GRAPH_NODES)[number];

/**
 * The home page's graph as a course map: finished boxes are ticked, the current one glows, the rest
 * wait. It has exactly eight boxes, so use it for courses with eight modules.
 */
const H = 13;
const NODES: { id: NodeId; cx: number; cy: number; w: number }[] = [
  { id: "base", cx: 50, cy: 106, w: 40 },
  { id: "lang", cx: 18, cy: 86, w: 34 },
  { id: "logic", cx: 52, cy: 72, w: 32 },
  { id: "resp", cx: 82, cy: 88, w: 35 },
  { id: "mid", cx: 50, cy: 52, w: 60 },
  { id: "prompt", cx: 19, cy: 27, w: 36 },
  { id: "verify", cx: 81, cy: 31, w: 36 },
  { id: "tools", cx: 50, cy: 8, w: 40 },
];
const N = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, (typeof NODES)[number]>;
const LINKS: [NodeId, NodeId][] = [["base", "lang"], ["base", "logic"], ["base", "resp"], ["lang", "mid"], ["logic", "mid"], ["resp", "mid"], ["mid", "prompt"], ["mid", "verify"], ["mid", "tools"], ["prompt", "tools"], ["verify", "tools"]];

export function CourseGraph({ mods, done, current, picked, onPick }: { mods: { node: NodeId; t: string }[]; done: NodeId[]; current: NodeId | null; picked: NodeId; onPick: (id: NodeId) => void }) {
  const title = Object.fromEntries(mods.map((m) => [m.node, m.t])) as Record<NodeId, string>;
  const lit = (id: NodeId) => done.includes(id) || id === current;
  return (
    <div className="relative mx-auto aspect-[5/5.9] w-full max-w-[30rem] select-none" style={{ containerType: "inline-size" }}>
      <svg viewBox="0 0 100 120" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" fill="none" aria-hidden="true">
        {LINKS.map(([a, b]) => {
          const [s, e] = [N[a], N[b]];
          const [y1, y2] = [s.cy - H / 2, e.cy + H / 2];
          const ym = (y1 + y2) / 2;
          const d = `M${s.cx} ${y1} C${s.cx} ${ym} ${e.cx} ${ym} ${e.cx} ${y2}`;
          const on = done.includes(a) && lit(b);
          return (
            <g key={a + b}>
              <path d={d} stroke="rgb(88 179 255)" strokeOpacity={on ? 1 : 0.28} strokeWidth={on ? 0.7 : 0.45} />
              {on ? <circle r="1" fill="#bfe3ff" className="motion-reduce:hidden"><animateMotion dur="3.2s" repeatCount="indefinite" path={d} /></circle> : null}
            </g>
          );
        })}
      </svg>
      {NODES.map((n) => {
        const isDone = done.includes(n.id);
        const now = n.id === current;
        return (
          <button
            key={n.id}
            type="button"
            aria-pressed={picked === n.id}
            onClick={() => onPick(n.id)}
            className={`absolute flex cursor-pointer items-center gap-[2cqw] border px-[2.4cqw] text-left transition-[border-color,box-shadow,background-color] duration-300 ${now ? "border-[#58b3ff] bg-gradient-to-b from-[#1c4685] to-[#14396f] text-white shadow-[0_0_32px_-4px_rgb(88_179_255/0.7)]" : isDone ? "border-[#58b3ff]/50 bg-[#10305f] text-white" : "border-white/20 bg-[#0a1832] text-white/70"} ${picked === n.id ? "ring-2 ring-white" : ""}`}
            style={{ left: `${n.cx - n.w / 2}%`, top: `${((n.cy - H / 2) / 120) * 100}%`, width: `${n.w}%`, height: `${(H / 120) * 100}%`, borderRadius: "clamp(6px,1.5cqw,11px)" }}
          >
            <span aria-hidden="true" className={`grid h-[46%] shrink-0 aspect-square place-items-center ${isDone ? "bg-brand-600 text-white" : now ? "bg-white text-brand-600" : "bg-white/10 text-white/50"}`}>
              <svg viewBox="0 0 24 24" className="h-[70%] w-[70%]" fill={now ? "currentColor" : "none"} stroke="currentColor" strokeWidth={now ? 0 : 3} strokeLinecap="square">
                <path d={isDone ? "m5 12.5 4.5 4.5L19 7.5" : now ? "M8 5v14l11-7z" : "M7 12h10"} />
              </svg>
            </span>
            <span className="min-w-0 truncate font-semibold leading-tight" style={{ fontSize: "clamp(13px,3.7cqw,18px)" }}>{title[n.id]}</span>
          </button>
        );
      })}
    </div>
  );
}
