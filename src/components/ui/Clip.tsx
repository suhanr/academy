"use client";

import { useEffect, useRef } from "react";
import type { ClipFile } from "@/content/clips";

/** A short loop without sound. It plays only while it is on screen; with reduced motion the picture stays still. */
export function Clip({ file, label, className = "", onTime }: { file: ClipFile; label: string; className?: string; onTime?: (seconds: number) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const see = new IntersectionObserver(([e]) => { if (e.isIntersecting) el.play().catch(() => undefined); else el.pause(); }, { threshold: 0.15 });
    see.observe(el);
    return () => see.disconnect();
  }, [file.video]);
  return (
    <video ref={ref} key={file.video} src={file.video} poster={file.poster} role="img" aria-label={label} muted loop playsInline disablePictureInPicture preload="none" tabIndex={-1} onTimeUpdate={onTime ? (e) => onTime(e.currentTarget.currentTime) : undefined} className={className} />
  );
}
