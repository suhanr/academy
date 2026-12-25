"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { formatDuration } from "@/lib/format";
import type { PlayerLabels } from "./labels";

export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const ICONS = {
  play: <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />,
  pause: <path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor" stroke="none" />,
  back: <path d="M4 5v5h5M4.500 10A8 8 0 1 1 4 13.500" />,
  forward: <path d="M20 5v5h-5M19.500 10A8 8 0 1 0 20 13.500" />,
  sound: <path d="M4 9.500v5h3.500L12 18V6L7.500 9.500H4Zm11.500-.5a4.500 4.500 0 0 1 0 6m2.500-8.500a8 8 0 0 1 0 11" />,
  silent: <path d="M4 9.500v5h3.500L12 18V6L7.500 9.500H4Zm12 .5 5 5m0-5-5 5" />,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5m11-5v5h-5" />,
  small: <path d="M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5" />,
};

function Glyph({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square" className="h-5 w-5" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

function Tool({ label, onClick, className = "", children, ...aria }: { label: string; onClick: () => void; className?: string; children: ReactNode; "aria-expanded"?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`grid h-11 w-11 shrink-0 cursor-pointer place-items-center text-white hover:bg-white/15 ${className}`} {...aria}>
      {children}
    </button>
  );
}

/** The bar under the picture. One line when there is room; on a phone the seek line gets its own. */
export function Controls({
  labels,
  lang,
  idle,
  playing,
  time,
  duration,
  rate,
  volume,
  full,
  onToggle,
  onSeek,
  onNudge,
  onRate,
  onMute,
  onVolume,
  onFull,
}: {
  labels: PlayerLabels;
  lang: Lang;
  /** Before the first play: only the play button and the seek line. */
  idle: boolean;
  playing: boolean;
  time: number;
  duration: number;
  rate: number;
  /** 0 when muted. */
  volume: number;
  full: boolean;
  onToggle: () => void;
  onSeek: (sec: number) => void;
  /** Moves by some seconds; quick repeats add up to one jump. */
  onNudge: (sec: number) => void;
  onRate: (rate: number) => void;
  onMute: () => void;
  onVolume: (volume: number) => void;
  onFull: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [point, setPoint] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const speed = useRef<HTMLDivElement>(null);
  const clock = (sec: number) => formatDuration(Math.floor(sec), lang);
  const rateText = (r: number) => `${new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US").format(r)}×`;

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !speed.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  // The jump happens when the finger lifts, not all along the way: each one loads new video.
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
  };
  const shown = dragging && point !== null ? point * duration : time;
  const percent = duration ? clamp((shown / duration) * 100, 0, 100) : 0;

  return (
    <div className="relative flex flex-wrap items-center px-2 pb-2 text-white @2xl:gap-x-2 @2xl:px-4 @2xl:pb-3">
      <button type="button" onClick={onToggle} aria-label={playing ? labels.pause : labels.play} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center bg-white text-brand-600 hover:bg-slate-50">
        <Glyph name={playing ? "pause" : "play"} />
      </button>

      <div className={`flex min-w-0 items-center gap-3 px-1 @2xl:px-2 ${idle ? "flex-1" : "order-first basis-full @2xl:order-none @2xl:flex-1 @2xl:basis-0"}`}>
        <div
          role="slider"
          tabIndex={0}
          aria-label={labels.seek}
          aria-valuemin={0}
          aria-valuemax={Math.floor(duration)}
          aria-valuenow={Math.floor(shown)}
          aria-valuetext={`${clock(shown)} / ${clock(duration)}`}
          className="group relative flex h-9 min-w-0 flex-1 cursor-pointer touch-none items-center @2xl:h-11"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            setPoint(at(e));
          }}
          onPointerMove={(e) => setPoint(at(e))}
          onPointerUp={(e) => {
            setDragging(false);
            if (dragging) onSeek(at(e) * duration);
            if (e.pointerType !== "mouse") setPoint(null);
          }}
          onPointerCancel={() => {
            setDragging(false);
            setPoint(null);
          }}
          onPointerLeave={() => {
            if (!dragging) setPoint(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Home" && e.key !== "End") return;
            e.preventDefault();
            onSeek(e.key === "Home" ? 0 : Math.max(0, duration - 5));
          }}
        >
          <span className="h-1.5 w-full bg-white/25 transition-[height] group-hover:h-2">
            <span className="relative block h-full bg-[#f5b301]" style={{ width: `${percent}%` }}>
              <span className={`absolute -right-1.5 top-1/2 h-4 w-3 -translate-y-1/2 bg-white ${dragging ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`} />
            </span>
          </span>
          {point !== null && duration ? (
            <span aria-hidden="true" className="pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 bg-ink px-2 py-1 text-[13px] leading-none" style={{ left: `${clamp(point * 100, 5, 95)}%` }}>
              {clock(point * duration)}
            </span>
          ) : null}
        </div>
        <span className="shrink-0 whitespace-nowrap text-[14px] tabular-nums">
          {clock(shown)} / {clock(duration)}
        </span>
      </div>

      {idle ? null : (
        <>
          <Tool label={labels.back} onClick={() => onNudge(-10)}>
            <Glyph name="back" />
          </Tool>
          <Tool label={labels.forward} onClick={() => onNudge(10)}>
            <Glyph name="forward" />
          </Tool>
          <span className="flex-1 @2xl:hidden" />
          <div ref={speed} className="@2xl:relative">
            <Tool label={`${labels.speed}: ${rateText(rate)}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="w-auto! min-w-11 px-1 text-[15px] font-medium">
              {rateText(rate)}
            </Tool>
            {menu ? (
              <div role="group" aria-label={labels.speed} className="absolute inset-x-2 bottom-14 flex bg-ink @2xl:inset-x-auto @2xl:bottom-full @2xl:right-0 @2xl:mb-1">
                {RATES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={r === rate}
                    onClick={() => {
                      onRate(r);
                      setMenu(false);
                    }}
                    className={`h-11 min-w-0 flex-1 cursor-pointer whitespace-nowrap text-[14px] font-medium @2xl:w-14 @2xl:flex-none ${r === rate ? "bg-brand-600" : "hover:bg-white/15"}`}
                  >
                    {rateText(r)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <Tool label={volume > 0 ? labels.mute : labels.unmute} onClick={onMute}>
            <Glyph name={volume > 0 ? "sound" : "silent"} />
          </Tool>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            aria-label={labels.volume}
            onChange={(e) => onVolume(Number(e.target.value))}
            className="mr-1 hidden h-1 w-16 cursor-pointer accent-white [@media(hover:hover)]:@2xl:block"
          />
          <Tool label={full ? labels.fullExit : labels.full} onClick={onFull}>
            <Glyph name={full ? "small" : "full"} />
          </Tool>
        </>
      )}
    </div>
  );
}
