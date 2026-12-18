"use client";

import { useEffect, useRef } from "react";

/** One line of display type scaled so it spans its container exactly, edge to edge. */
export function FitText({ text, className = "" }: { text: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const b = box.current;
    const l = line.current;
    if (!b || !l) return;
    const fit = () => {
      l.style.fontSize = "100px";
      const w = l.getBoundingClientRect().width;
      // Fit the text to the box's content width, so padding on the box is respected and nothing is clipped.
      const cs = getComputedStyle(b);
      const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (w > 0 && room > 0) l.style.fontSize = `${(100 * room) / w}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [text]);

  return (
    <div ref={box} aria-hidden="true" className={`select-none overflow-hidden ${className}`}>
      <span ref={line} className="inline-block whitespace-nowrap" style={{ fontSize: "15vw" }}>
        {text}
      </span>
    </div>
  );
}
