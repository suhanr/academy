"use client";

import { useState, type ButtonHTMLAttributes, type PointerEvent } from "react";

export type Drop = { list: string; index: number };
export type Drag = { kind: string; id: string; label: string };

/**
 * Drag and drop for mouse, touch and pen. A list says data-list="id" data-accepts="kind", its rows say
 * data-row="kind". The hook finds the list and the gap under the pointer; the caller does the move.
 */
export function useDnd(onDrop: (d: Drag, to: Drop) => void) {
  const [drag, setDrag] = useState<(Drag & { x: number; y: number }) | null>(null);
  const [over, setOver] = useState<Drop | null>(null);
  type Live = { d: Drag; to: Drop | null; x: number; y: number; moved: boolean; raf: number };

  const find = (x: number, y: number, kind: string): Drop | null => {
    const hit = document.elementsFromPoint(x, y).map((e) => e.closest<HTMLElement>(`[data-accepts="${kind}"]`)).find(Boolean);
    if (!hit) return null;
    const rows = [...hit.querySelectorAll<HTMLElement>(`[data-row="${kind}"]`)].filter((r) => r.closest("[data-list]") === hit || r.parentElement?.closest(`[data-accepts="${kind}"]`) === hit);
    const i = rows.findIndex((r) => {
      const b = r.getBoundingClientRect();
      return y < b.top + b.height / 2;
    });
    return { list: hit.dataset.list!, index: i < 0 ? rows.length : i };
  };

  const start = (d: Drag) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const s: Live = { d, to: null, x: e.clientX, y: e.clientY, moved: false, raf: 0 };
    const from = { x: e.clientX, y: e.clientY };
    const update = () => {
      s.to = find(s.x, s.y, d.kind);
      setOver((o) => (o?.list === s.to?.list && o?.index === s.to?.index ? o : s.to));
      setDrag({ ...d, x: s.x, y: s.y });
    };
    // Near the top or bottom edge the page scrolls along (or the sheet the drag started in). Not for
    // a drag that only starts there, like one from a bar at the top: it has to head for the edge.
    const box = (e.currentTarget as Element).closest("[data-scroll]") ?? window;
    const zone = (y: number) => (y < 150 ? -1 : y > innerHeight - 90 ? 1 : 0);
    let resting = zone(from.y);
    const scroll = () => {
      const v = zone(s.y);
      if (v !== resting || (s.y - from.y) * v > 24) resting = 0;
      if (s.moved && v && !resting) {
        box.scrollBy({ top: v * 11, behavior: "instant" });
        update();
      }
      s.raf = requestAnimationFrame(scroll);
    };
    s.raf = requestAnimationFrame(scroll);
    const move = (ev: globalThis.PointerEvent) => {
      s.x = ev.clientX;
      s.y = ev.clientY;
      if (!s.moved && Math.hypot(s.x - from.x, s.y - from.y) < 5) return;
      s.moved = true;
      update();
    };
    const end = (commit: boolean) => () => {
      cancelAnimationFrame(s.raf);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", cancel);
      removeEventListener("keydown", escape, true);
      if (commit && s.moved && s.to) onDrop(d, s.to);
      setDrag(null);
      setOver(null);
    };
    const up = end(true);
    const cancel = end(false);
    const escape = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
    addEventListener("keydown", escape, true);
  };

  const ghost = drag ? (
    <div className="pointer-events-none fixed left-0 top-0 z-[90] max-w-[18rem] truncate bg-brand-600 px-4 py-2.5 text-[15px] font-medium text-white shadow-lift" style={{ transform: `translate(${drag.x + 12}px,${drag.y + 10}px) rotate(-2deg)` }}>
      {drag.label}
    </div>
  ) : null;
  return { start, drag, over, ghost };
}

/** Moves one item of an array; `to` is a gap index counted before the item is taken out. */
export function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to > from ? to - 1 : to, 0, x!);
  return next;
}

export function Grip({ label, className = "", ...rest }: { label: string; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={`grid w-9 shrink-0 cursor-grab touch-none place-items-center self-stretch text-slate-400 hover:text-brand-600 active:cursor-grabbing ${className}`} {...rest}>
      <svg viewBox="0 0 12 18" className="h-[18px] w-3" fill="currentColor" aria-hidden="true">
        {[2, 8, 14].map((y) => [1, 8].map((x) => <rect key={`${x}${y}`} x={x} y={y - 1} width="3" height="3" />))}
      </svg>
    </button>
  );
}
