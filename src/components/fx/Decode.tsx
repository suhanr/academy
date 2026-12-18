"use client";

import { useEffect, useRef, useState } from "react";

const SET = "01<>/_#+*";

/**
 * Text that "decodes" once, the first time it scrolls into view: every letter flickers through
 * code characters, then settles from left to right. The real text is already in the server HTML,
 * so search engines, screen readers and people who prefer reduced motion see it as it is.
 */
export function Decode({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(text);

  useEffect(() => {
    const el = ref.current;
    if (!el || !text.trim()) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const chars = [...text];
    let frame = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const total = Math.min(900, 260 + chars.length * 28);
        const run = (now: number) => {
          const p = Math.min(1, (now - start) / total);
          const settled = Math.floor(p * chars.length);
          setShown(chars.map((c, i) => (c === " " || i < settled ? c : SET[Math.floor(Math.random() * SET.length)])).join(""));
          if (p < 1) frame = requestAnimationFrame(run);
          else setShown(text);
        };
        frame = requestAnimationFrame(run);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [text]);

  return (
    <span ref={ref} className={className} aria-label={text}>
      <span aria-hidden="true">{shown}</span>
    </span>
  );
}
