"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * The hero's picture for "build common sense first, then put AI to work", drawn as a small node graph:
 * common sense at the bottom feeds language, logic and response, those feed how the model thinks, and that
 * leads to prompting, checking and finally the tools. Curved wires carry travelling pulses. Pointing at a node
 * (or letting the picture cycle through them by itself) lights that node and its wires and dims the rest.
 *
 * Like the hero text it follows the scroll: the layers come in from the bottom up, eased so a flick never
 * jerks them. Only opacity and transform are written, straight to the elements. Everything is square.
 * With reduced motion the whole graph is shown, still.
 */
export type GraphLabels = {
  base: string;
  baseSub: string;
  lang: string;
  langSub: string;
  logic: string;
  logicSub: string;
  resp: string;
  respSub: string;
  mid: string;
  midSub: string;
  prompt: string;
  promptSub: string;
  verify: string;
  verifySub: string;
  tools: string;
  toolsSub: string;
  step1: string;
  step2: string;
  core: string;
};

type Id = "base" | "lang" | "logic" | "resp" | "mid" | "prompt" | "verify" | "tools";

const H = 12; // card height in drawing units (the drawing is 100 wide, 120 tall)
const NODES: { id: Id; cx: number; cy: number; w: number; icon: string; badge?: "step1" | "core" | "step2"; when: [number, number] }[] = [
  { id: "base", cx: 50, cy: 106, w: 36, icon: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z", badge: "step1", when: [0, 0.24] },
  { id: "lang", cx: 18, cy: 86, w: 34, icon: "M4 5h16v11H9l-5 4z", when: [0.16, 0.38] },
  { id: "logic", cx: 52, cy: 74, w: 34, icon: "M6 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM18 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 7v10M18 7c0 6-12 3-12 10", when: [0.2, 0.42] },
  { id: "resp", cx: 83, cy: 88, w: 34, icon: "M4 7h16M4 12h12M4 17h8", when: [0.24, 0.46] },
  { id: "mid", cx: 50, cy: 52, w: 46, icon: "M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z", badge: "core", when: [0.38, 0.62] },
  { id: "prompt", cx: 20, cy: 26, w: 34, icon: "M4 6l6 6-6 6M13 18h7", when: [0.56, 0.78] },
  { id: "verify", cx: 80, cy: 30, w: 34, icon: "M4 12l5 5L20 6", when: [0.6, 0.82] },
  { id: "tools", cx: 50, cy: 8, w: 36, icon: "M13 2L4 14h7l-1 8 9-12h-7z", badge: "step2", when: [0.76, 1] },
];
const NODE = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<Id, (typeof NODES)[number]>;

// [from (lower), to (upper)]
const LINKS: [Id, Id][] = [
  ["base", "lang"], ["base", "logic"], ["base", "resp"],
  ["lang", "mid"], ["logic", "mid"], ["resp", "mid"],
  ["mid", "prompt"], ["mid", "verify"], ["mid", "tools"],
  ["prompt", "tools"], ["verify", "tools"],
];
const EDGES = LINKS.map(([a, b], i) => {
  const s = NODE[a];
  const t = NODE[b];
  const x1 = s.cx;
  const y1 = s.cy - H / 2;
  const x2 = t.cx;
  const y2 = t.cy + H / 2;
  const ym = (y1 + y2) / 2;
  return { a, b, d: `M${x1} ${y1} C${x1} ${ym} ${x2} ${ym} ${x2} ${y2}`, when: [s.when[0] + 0.06, t.when[1]] as [number, number], delay: (i * 0.73) % 3.4 };
});
// The order the picture walks through by itself when nobody is pointing at it: the way the course goes.
const TOUR: Id[] = ["base", "logic", "mid", "verify", "tools", "mid", "prompt", "tools"];

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (u: number) => 1 - Math.pow(1 - u, 3);
const RISE = 18;
const EASE_RATE = 8;

/** Scroll progress of the graph, 0 while it is still below the middle of the screen, 1 once it is fully up. */
function useScrollReveal(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const parts = Array.from(root.querySelectorAll<HTMLElement | SVGElement>("[data-reveal]")).map((el) => {
      const [a, b] = (el.getAttribute("data-reveal") ?? "0 1").split(" ").map(Number);
      return { el, a, b, move: el.hasAttribute("data-rise") };
    });
    let raf = 0;
    let last = 0;
    let target = 0;
    let cur = 0;
    const read = () => {
      const r = root.getBoundingClientRect();
      const vh = window.innerHeight;
      target = clamp((vh * 0.75 - r.top) / (vh * 0.55));
    };
    const render = () => {
      for (const { el, a, b, move } of parts) {
        const u = ease(clamp((cur - a) / (b - a)));
        el.style.opacity = u.toFixed(3);
        if (move) el.style.transform = `translate3d(0,${((1 - u) * RISE).toFixed(1)}px,0)`;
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
  }, [ref]);
}

export function ThinkingGraph({ labels }: { labels: GraphLabels }) {
  const ref = useRef<HTMLDivElement>(null);
  const [calm, setCalm] = useState(false); // reduced motion: no pulses, no touring
  const [visible, setVisible] = useState(false);
  const [pointed, setPointed] = useState<Id | null>(null);
  const [step, setStep] = useState(0);
  useScrollReveal(ref);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCalm(!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (calm || !visible || pointed) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % TOUR.length), 2400);
    return () => window.clearInterval(id);
  }, [calm, visible, pointed]);

  const hot: Id | null = pointed ?? (calm || !visible ? null : TOUR[step]);
  const linked = (id: Id) => hot === null || id === hot || LINKS.some(([a, b]) => (a === hot && b === id) || (b === hot && a === id));
  const edgeOn = (a: Id, b: Id) => hot === null || a === hot || b === hot;

  const title: Record<Id, string> = { base: labels.base, lang: labels.lang, logic: labels.logic, resp: labels.resp, mid: labels.mid, prompt: labels.prompt, verify: labels.verify, tools: labels.tools };
  const sub: Record<Id, string> = { base: labels.baseSub, lang: labels.langSub, logic: labels.logicSub, resp: labels.respSub, mid: labels.midSub, prompt: labels.promptSub, verify: labels.verifySub, tools: labels.toolsSub };
  const badge = { step1: labels.step1, step2: labels.step2, core: labels.core };

  return (
    <div
      ref={ref}
      aria-hidden="true"
      onPointerLeave={() => setPointed(null)}
      className="relative mx-auto aspect-[5/6] w-[min(100%,46rem,calc((100svh-8rem)*5/6))] select-none"
      style={{ containerType: "inline-size" }}
    >
      {/* a faint grid that fades out toward the edges, and a soft glow behind the middle */}
      <div
        className="absolute inset-[-6%]"
        style={{
          backgroundImage: "linear-gradient(rgb(88 179 255/0.07) 1px,transparent 1px),linear-gradient(90deg,rgb(88 179 255/0.07) 1px,transparent 1px)",
          backgroundSize: "6.25% 5.2%",
          maskImage: "radial-gradient(closest-side,#000 40%,transparent 100%)",
          WebkitMaskImage: "radial-gradient(closest-side,#000 40%,transparent 100%)",
        }}
      />
      <div className="absolute inset-0" style={{ background: "radial-gradient(48% 40% at 50% 44%,rgb(46 120 255/0.22),transparent 70%)" }} />

      <svg viewBox="0 0 100 120" className="absolute inset-0 h-full w-full overflow-visible" fill="none">
        {EDGES.map((e) => {
          const on = edgeOn(e.a, e.b);
          return (
            <g key={`${e.a}-${e.b}`} data-reveal={`${e.when[0]} ${e.when[1]}`}>
              <g style={{ opacity: on ? 1 : 0.18, transition: "opacity .45s" }}>
                <path d={e.d} stroke="rgb(88 179 255)" strokeOpacity={hot !== null && on ? 0.9 : 0.34} strokeWidth={hot !== null && on ? 0.55 : 0.35} style={{ transition: "stroke-opacity .45s, stroke-width .45s" }} />
                {calm ? null : (
                  <circle r="0.9" fill="#bfe3ff" opacity="0">
                    <animateMotion dur="3.4s" begin={`${e.delay}s`} repeatCount="indefinite" path={e.d} />
                    <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.88;1" dur="3.4s" begin={`${e.delay}s`} repeatCount="indefinite" />
                  </circle>
                )}
              </g>
            </g>
          );
        })}
      </svg>

      {NODES.map((n) => {
        const on = linked(n.id);
        const lit = hot === n.id;
        return (
          <div
            key={n.id}
            className="absolute"
            style={{ left: `${n.cx - n.w / 2}%`, top: `${((n.cy - H / 2) / 120) * 100}%`, width: `${n.w}%`, height: `${(H / 120) * 100}%` } as CSSProperties}
          >
            <div data-reveal={`${n.when[0]} ${n.when[1]}`} data-rise="" className="h-full w-full">
              <div
                onPointerEnter={() => setPointed(n.id)}
                className={`relative flex h-full w-full items-center gap-[2.2cqw] border px-[2cqw] transition-[opacity,border-color,background-color,box-shadow] duration-500 ${
                  lit ? "border-[#58b3ff] bg-[#0e2347] shadow-[0_0_28px_-4px_rgb(88_179_255/0.65)]" : "border-white/12 bg-[#0a1630]/90"
                }`}
                style={{ opacity: on ? 1 : 0.3 }}
              >
                <span className={`grid aspect-square h-[62%] shrink-0 place-items-center border transition-colors duration-500 ${lit ? "border-[#58b3ff]/70 bg-[#58b3ff]/20 text-[#bfe3ff]" : "border-white/15 bg-white/[0.05] text-[#7fb8f5]"}`}>
                  <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter">
                    <path d={n.icon} />
                  </svg>
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate font-semibold text-white" style={{ fontSize: "clamp(11px,2.9cqw,17px)" }}>{title[n.id]}</span>
                  <span className="mt-[0.4cqw] block truncate text-white/50" style={{ fontSize: "clamp(9px,2cqw,12px)" }}>{sub[n.id]}</span>
                </span>
                {n.badge ? (
                  <span className="absolute -top-[1.4cqw] right-[1.6cqw] border border-[#58b3ff]/50 bg-[#081634] px-[1.2cqw] py-px font-medium uppercase tracking-wide text-[#8fc6ff]" style={{ fontSize: "clamp(8px,1.7cqw,11px)" }}>
                    {badge[n.badge]}
                  </span>
                ) : null}
                <span className={`absolute bottom-0 left-0 h-[2px] bg-[#58b3ff] transition-[width] duration-500 ${lit ? "w-full" : "w-0"}`} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
