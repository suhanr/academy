"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A small "console" window whose lines type themselves out the first time it scrolls into view.
 * Pure decoration (aria-hidden); the full text is in the server HTML so nothing depends on the script.
 */
export function ConsoleLog({ title, lines, className = "" }: { title: string; lines: string[]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const full = lines.join("\n");
  const [count, setCount] = useState(full.length);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const run = (now: number) => {
          const n = Math.min(full.length, Math.floor((now - start) / 32));
          setCount(n);
          if (n < full.length) frame = requestAnimationFrame(run);
        };
        setCount(0);
        frame = requestAnimationFrame(run);
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [full]);

  const typed = full.slice(0, count).split("\n");
  return (
    <div ref={ref} aria-hidden="true" className={`console-log ${className}`}>
      <div className="console-tab">{title}</div>
      <pre className="console-body">
        {typed.map((l, i) => (
          <span key={i} className="console-line">
            <span className="console-no">{String(i + 1).padStart(2, "0")}</span>
            {l}
            {i === typed.length - 1 && count < full.length ? <span className="console-caret" /> : null}
            {"\n"}
          </span>
        ))}
      </pre>
    </div>
  );
}
