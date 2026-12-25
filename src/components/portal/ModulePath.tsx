"use client";

/**
 * The learning map for a course that does not have the graph's eight modules: the same boxes and
 * lines as CourseGraph, climbing from the first module at the bottom to the last one at the top.
 * Up to five modules stand one per row, more than that two per row.
 */
const H = 14;
const EDGE = 2;

type Box = { cx: number; cy: number; w: number };

function layout(count: number): { boxes: Box[]; height: number } {
  const pairs = count > 5;
  const rows = pairs ? Math.ceil(count / 2) : count;
  const pitch = pairs ? 28 : 23;
  const lift = pairs ? 8 : 0;
  const height = (rows - 1) * pitch + H + lift + 2 * EDGE;
  const boxes = Array.from({ length: count }, (_, i) => {
    const row = pairs ? Math.floor(i / 2) : i;
    const second = pairs && i % 2 === 1;
    const alone = count === 1 || (pairs && i === count - 1 && !second);
    // The path swings: every other row runs from right to left.
    const right = second !== (row % 2 === 1);
    const [cx, w] = alone ? [50, 62] : pairs ? [right ? 76 : 24, 46] : [right ? 67 : 33, 62];
    return { cx, w, cy: height - EDGE - H / 2 - row * pitch - (second ? lift : 0) };
  });
  return { boxes, height };
}

function link(a: Box, b: Box): string {
  // Neighbours in one row join side to side, rows join top to bottom.
  if (Math.abs(a.cy - b.cy) < H) {
    const dir = Math.sign(b.cx - a.cx);
    const [x1, x2] = [a.cx + (dir * a.w) / 2, b.cx - (dir * b.w) / 2];
    const mid = (x1 + x2) / 2;
    return `M${x1} ${a.cy} C${mid} ${a.cy} ${mid} ${b.cy} ${x2} ${b.cy}`;
  }
  const [y1, y2] = [a.cy - H / 2, b.cy + H / 2];
  const mid = (y1 + y2) / 2;
  return `M${a.cx} ${y1} C${a.cx} ${mid} ${b.cx} ${mid} ${b.cx} ${y2}`;
}

export type PathModule = { id: string; title: string; state: "done" | "now" | "wait"; number: string };

export function ModulePath({ modules, picked, onPick }: { modules: PathModule[]; picked: number; onPick: (index: number) => void }) {
  const { boxes, height } = layout(modules.length);
  return (
    <div className="relative mx-auto w-full max-w-[30rem] select-none" style={{ containerType: "inline-size", aspectRatio: `100 / ${height}` }}>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" fill="none" aria-hidden="true">
        {boxes.slice(1).map((b, i) => {
          const d = link(boxes[i], b);
          const on = modules[i].state === "done" && modules[i + 1].state !== "wait";
          return (
            <g key={modules[i + 1].id}>
              <path d={d} stroke="rgb(88 179 255)" strokeOpacity={on ? 1 : 0.28} strokeWidth={on ? 0.7 : 0.45} />
              {on ? (
                <circle r="1" fill="#bfe3ff" className="motion-reduce:hidden">
                  <animateMotion dur="3.2s" repeatCount="indefinite" path={d} />
                </circle>
              ) : null}
            </g>
          );
        })}
      </svg>
      {modules.map((m, i) => {
        const { cx, cy, w } = boxes[i];
        const box = m.state === "now" ? "border-[#58b3ff] bg-[#17407c] text-white shadow-[0_0_32px_-4px_rgb(88_179_255/0.7)]" : m.state === "done" ? "border-[#58b3ff]/50 bg-[#10305f] text-white" : "border-white/20 bg-[#0a1832] text-white/75";
        const mark = m.state === "now" ? "bg-white text-brand-600" : m.state === "done" ? "bg-brand-600 text-white" : "bg-white/10 text-white/70";
        return (
          // The invisible edge (before:) keeps the box finger-sized on the smallest phones.
          <button
            key={m.id}
            type="button"
            aria-pressed={picked === i}
            onClick={() => onPick(i)}
            className={`absolute flex cursor-pointer before:absolute before:-inset-1.5 items-center gap-[2cqw] border px-[2.4cqw] text-left transition-[border-color,box-shadow,background-color] duration-300 ${box} ${picked === i ? "ring-2 ring-white" : ""}`}
            style={{ left: `${cx - w / 2}%`, top: `${((cy - H / 2) / height) * 100}%`, width: `${w}%`, height: `${(H / height) * 100}%`, borderRadius: "clamp(6px,1.5cqw,11px)" }}
          >
            <span aria-hidden="true" className={`grid aspect-square h-[46%] shrink-0 place-items-center ${mark}`}>
              {m.state === "wait" ? (
                <span className="text-[clamp(12px,3.2cqw,15px)] font-semibold leading-none">{m.number}</span>
              ) : (
                <svg viewBox="0 0 24 24" className="h-[70%] w-[70%]" fill={m.state === "now" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={m.state === "now" ? 0 : 3} strokeLinecap="square">
                  <path d={m.state === "done" ? "m5 12.5 4.5 4.5L19 7.5" : "M8 5v14l11-7z"} />
                </svg>
              )}
            </span>
            <span className="line-clamp-2 min-w-0 font-semibold leading-[1.25]" style={{ fontSize: "clamp(13px,3.6cqw,17px)" }}>
              {m.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}
