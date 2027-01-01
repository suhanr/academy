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
    // With "reduce motion" on, every change is a very short transition and a measure would read the old size.
    l.style.transition = "none";
    const fit = () => {
      l.style.fontSize = "100px";
      // Not the painted size: the line may be moving in while this runs.
      const w = l.offsetWidth;
      // Fit the text to the box's content width, so padding on the box is respected and nothing is clipped.
      const cs = getComputedStyle(b);
      const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (w > 0 && room > 0) l.style.fontSize = `${(99.5 * room) / w}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    // The Bangla letters come in files of their own, sometimes long after the first measure.
    ro.observe(l);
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
