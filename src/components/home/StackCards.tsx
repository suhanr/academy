"use client";

import { useEffect, useRef, type ReactNode } from "react";

const FIRST = 76; // clears the header
const STEP = 26; // the edge of each card that stays in sight

/** Where the k-th card sticks. A card taller than the screen sticks later, once its foot has been seen. */
const stop = (k: number) => FIRST + k * STEP;

/** Cards that pile up on each other while scrolling. */
export function StackCards({ children, className = "" }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const cards = Array.from(el.children) as HTMLElement[];
    const place = () => cards.forEach((c, k) => (c.style.top = `${Math.min(stop(k), window.innerHeight - c.offsetHeight - 12)}px`));
    const seen = new ResizeObserver(place);
    cards.forEach((c) => seen.observe(c));
    window.addEventListener("resize", place);
    return () => {
      seen.disconnect();
      window.removeEventListener("resize", place);
    };
  }, []);
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}
