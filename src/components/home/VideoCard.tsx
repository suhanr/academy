"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type VideoCardLabels = {
  play: string;
  pause: string;
  mute: string;
  unmute: string;
  fullscreen: string;
  close: string;
  seek: string;
  speed: string;
  back: string;
  forward: string;
  expand: string;
  shrink: string;
  more: string;
  volume: string;
};

/** A video of the media library, played from this server. The sprite is a sheet of small frames for the seek bar preview. */
export type VideoSource = {
  src: string;
  mime: string;
  durationSec: number | null;
  sprite: { url: string; interval: number; cols: number; rows: number; frames: number; tw: number; th: number } | null;
};

type FullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const ACCENT = "#f5b301";

const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const rateText = (r: number) => `${r}×`;

/**
 * The hero's video card: a poster with a round play button. The video file loads only after a click, from
 * this server, and plays under the site's own controls: play and pause, 10 seconds back and forward, a seek
 * bar with a time tag, the time, speed, sound, a bigger in-page view (desktop) and full screen. The speaker button opens the volume bar. On desktop the
 * card plays right where it sits, as it is (no frame, no dimming); the bigger view grows it over a dimmed
 * backdrop, and full screen takes the whole screen. Esc, the close button or a click outside brings it back.
 */
export function VideoCard({
  video,
  fallbackHref,
  title,
  labels,
  poster,
  className = "",
  wrapClassName = "",
  wrapPlayingClassName = "",
  wrapStyle,
  backdrop = true,
}: {
  video: VideoSource | null;
  fallbackHref: string;
  title: string;
  labels: VideoCardLabels;
  poster: ReactNode;
  /** Classes of the card itself. */
  className?: string;
  /** Classes of the box around the card; the extra ones while the bigger view is on (desktop). The video plays in the card as it is; the bigger view and full screen are opt-in. */
  wrapClassName?: string;
  wrapPlayingClassName?: string; // while the bigger view is on
  wrapStyle?: CSSProperties;
  /** Dim the page behind the playing card. Off when the parent dims its own stage (the hero story listens for "videocard-active"). */
  backdrop?: boolean;
}) {
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(video?.durationSec ?? 0);
  const [rate, setRate] = useState(1);
  const [menu, setMenu] = useState(false);
  const [more, setMore] = useState(false);
  const [vol, setVol] = useState(false);
  // On a phone the playing video opens as a full-screen layer (portrait), decided when the play button is pressed.
  const [overlay, setOverlay] = useState(false);
  const [big, setBig] = useState(false);
  const [awake, setAwake] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const [canFull, setCanFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const volRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const pausedRef = useRef(true);
  const sleepTimer = useRef(0);
  const barShown = useRef(true);
  const hiddenOnDown = useRef(false);
  const active = started && !!video && !failed;

  const stop = useCallback(() => {
    setStarted(false);
    setReady(false);
    setBuffering(false);
    setPaused(true);
    pausedRef.current = true;
    setTime(0);
    setMenu(false);
    setMore(false);
    setVol(false);
    setBig(false);
    setOverlay(false);
    setRate(1);
    if (document.fullscreenElement) void document.exitFullscreen?.();
  }, []);

  useEffect(() => {
    // Fullscreen is not offered on every phone browser; hide the button where it is missing.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanFull(!!document.fullscreenEnabled || "webkitEnterFullscreen" in HTMLVideoElement.prototype);
  }, []);

  useEffect(() => () => window.clearTimeout(sleepTimer.current), []);

  // Tell the surroundings when the bigger view is on, so they can dim themselves. Playing in place leaves the page as it is.
  useEffect(() => {
    const el = wrapRef.current;
    const on = active && big;
    el?.dispatchEvent(new CustomEvent("videocard-active", { bubbles: true, detail: on }));
    return () => {
      if (on) el?.dispatchEvent(new CustomEvent("videocard-active", { bubbles: true, detail: false }));
    };
  }, [active, big]);

  // The phone's full-screen layer holds the page still, and gives the screen back to portrait when full screen ends.
  useEffect(() => {
    if (!active || !overlay) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onChange = () => {
      if (!document.fullscreenElement) screen.orientation?.unlock?.();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, [active, overlay]);

  // The speed menu closes on a click anywhere else.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menu]);

  // The phone's "more" menu closes on a click anywhere else, too.
  useEffect(() => {
    if (!more) return;
    const onDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMore(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [more]);

  // The volume bar closes on a click anywhere else, too.
  useEffect(() => {
    if (!vol) return;
    const onDown = (e: PointerEvent) => {
      if (volRef.current && !volRef.current.contains(e.target as Node)) setVol(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [vol]);

  const seekBy = useCallback((d: number) => {
    const v = videoRef.current;
    if (!v) return;
    const end = Number.isFinite(v.duration) ? v.duration : Infinity;
    v.currentTime = clamp(v.currentTime + d, 0, end);
    setTime(v.currentTime);
  }, []);
  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  }, []);
  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.muted && v.volume === 0) v.volume = 0.5;
    v.muted = !v.muted;
  }, []);
  const changeVolume = useCallback((x: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = clamp(x, 0, 1);
    v.muted = x <= 0;
  }, []);
  const fullscreen = useCallback(() => {
    const el = overlay ? overlayRef.current : cardRef.current;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (document.fullscreenEnabled && el) {
      // On a phone, full screen means landscape: turn the screen sideways where the browser allows it (Android; iPhone turns by itself).
      void el.requestFullscreen?.().then(() => (overlay ? (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape") : undefined)).catch(() => undefined);
    } else (videoRef.current as FullscreenVideo | null)?.webkitEnterFullscreen?.(); // iPhone: only the video itself can go full screen
  }, [overlay]);
  const chooseRate = (r: number) => {
    if (videoRef.current) videoRef.current.playbackRate = r;
    setRate(r);
    setMenu(false);
  };

  // Keys while the video plays: Esc (first leaves the bigger view, then closes), space, arrows, m, f.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) {
        if (menu) setMenu(false);
        else if (more) setMore(false);
        else if (vol) setVol(false);
        else if (big) setBig(false);
        else stop();
        return;
      }
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("button,input,select,textarea,[role=slider]") || t.isContentEditable)) return;
      if (e.key === " ") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowLeft") seekBy(-10);
      else if (e.key === "ArrowRight") seekBy(10);
      else if (e.key === "m") toggleMute();
      else if (e.key === "f" && canFull) fullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, big, menu, more, vol, canFull, stop, toggle, seekBy, toggleMute, fullscreen]);

  // The controls fade away a few seconds after the last move while the video plays.
  const wake = () => {
    setAwake(true);
    window.clearTimeout(sleepTimer.current);
    sleepTimer.current = window.setTimeout(() => {
      if (!pausedRef.current) setAwake(false);
    }, 1500);
  };
  const showBar = paused || awake || menu || more || vol || !ready;
  useEffect(() => {
    barShown.current = showBar;
  }, [showBar]);

  // The seek bar: click or drag to jump, hover (or drag) shows the time under the pointer.
  const fracAt = (e: ReactPointerEvent) => {
    const r = barRef.current?.getBoundingClientRect();
    return r && r.width ? clamp((e.clientX - r.left) / r.width, 0, 1) : 0;
  };
  const seekTo = (f: number) => {
    const v = videoRef.current;
    if (!v || !duration) return;
    v.currentTime = f * duration;
    setTime(f * duration);
  };
  const onBarDown = (e: ReactPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    const f = fracAt(e);
    setHover(f);
    seekTo(f);
  };
  const onBarMove = (e: ReactPointerEvent) => {
    const f = fracAt(e);
    setHover(f);
    if (dragging.current) seekTo(f);
  };
  const onBarUp = (e: ReactPointerEvent) => {
    dragging.current = false;
    if (e.pointerType !== "mouse") setHover(null);
  };

  const pct = duration ? clamp((time / duration) * 100, 0, 100) : 0;
  const square = "grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#8fc6ff]";
  const solid = "border border-white/15 bg-ink/70";
  const icon = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, className: "h-[18px] w-[18px]" } as const;

  const interact = active
    ? {
        onPointerMove: wake,
        // A tap while the controls are hidden only brings them back; it does not pause the video.
        onPointerDownCapture: () => {
          hiddenOnDown.current = !barShown.current;
          wake();
        },
      }
    : {};

  const playerUi = (
    <>
      <video
        ref={videoRef}
        src={video?.src}
        autoPlay
        playsInline
        preload="auto"
        disablePictureInPicture
        aria-label={title}
        className="absolute inset-0 h-full w-full rounded-[16px] bg-black object-contain [:fullscreen_&]:rounded-none"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onCanPlay={() => {
          setReady(true);
          setBuffering(false);
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onTimeUpdate={(e) => {
          if (!dragging.current) setTime(e.currentTarget.currentTime);
        }}
        onPlay={() => {
          pausedRef.current = false;
          setPaused(false);
          wake();
        }}
        onPause={() => {
          pausedRef.current = true;
          setPaused(true);
          setAwake(true);
        }}
        onVolumeChange={(e) => {
          setMuted(e.currentTarget.muted);
          setVolume(e.currentTarget.volume);
        }}
        onRateChange={(e) => setRate(e.currentTarget.playbackRate)}
        onEnded={stop}
        onError={() => setFailed(true)}
      />
      {/* A clear layer over the video: a click plays or pauses. */}
      <button type="button" tabIndex={-1} onClick={() => {
          if (hiddenOnDown.current) {
            hiddenOnDown.current = false;
            return;
          }
          toggle();
        }}
        aria-label={paused ? labels.play : labels.pause}
        className="absolute inset-0 cursor-pointer"
      >
        {ready && paused && !buffering ? (
          <span className="absolute left-1/2 top-1/2 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-play text-white shadow-[0_0_34px_rgb(46_94_240/0.65)] ring-2 ring-white/70">
            <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7" fill="currentColor" aria-hidden="true">
              <path d="M7 4.5v15l13-7.5z" />
            </svg>
          </span>
        ) : null}
        {!ready || buffering ? <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : null}
      </button>

      <div className={`transition-opacity duration-300 ${showBar ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 rounded-b-2xl bg-[linear-gradient(transparent,rgb(1_9_22/0.7))] [:fullscreen_&]:rounded-none" />
        <button type="button" onClick={stop} aria-label={labels.close} className={`${square} ${solid} absolute right-3 top-3`}>
          <svg {...icon} className="h-4 w-4" strokeWidth={2.4}>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        {/* One line along the bottom, like a thin bar: play, time, the seek line, volume, speed, size. It adapts to the width of the player itself. */}
        <div className="@container absolute inset-x-2 bottom-2 text-white">
          <div className="flex items-center gap-1 rounded-[12px] border border-white/10 bg-ink/65 px-1.5 py-1">
            <button type="button" onClick={toggle} aria-label={paused ? labels.play : labels.pause} className={square}>
              {paused ? (
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="currentColor" aria-hidden="true">
                  <path d="M7 4.5v15l13-7.5z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="currentColor" aria-hidden="true">
                  <path d="M6 4.5h4v15H6zm8 0h4v15h-4z" />
                </svg>
              )}
            </button>
            <button type="button" onClick={() => seekBy(-10)} aria-label={labels.back} title={labels.back} className={`${square} hidden @[34rem]:grid`}>
              <SkipIcon dir="back" />
            </button>
            <button type="button" onClick={() => seekBy(10)} aria-label={labels.forward} title={labels.forward} className={`${square} hidden @[34rem]:grid`}>
              <SkipIcon dir="fwd" />
            </button>
            <span className="label mx-1 shrink-0 whitespace-nowrap tabular-nums text-white/90">
              {clock(time)} <span className="hidden text-white/55 @[24rem]:inline">/ {clock(duration)}</span>
            </span>

            {/* The seek line: amber up to now, a white handle; hovering or dragging shows the time and a small frame. */}
            <div
              ref={barRef}
              role="slider"
              tabIndex={0}
              aria-label={labels.seek}
              aria-valuemin={0}
              aria-valuemax={Math.floor(duration)}
              aria-valuenow={Math.floor(time)}
              aria-valuetext={`${clock(time)} / ${clock(duration)}`}
              onPointerDown={onBarDown}
              onPointerMove={onBarMove}
              onPointerUp={onBarUp}
              onPointerCancel={onBarUp}
              onPointerLeave={() => {
                if (!dragging.current) setHover(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") seekBy(-5);
                else if (e.key === "ArrowRight") seekBy(5);
                else if (e.key === "Home") seekTo(0);
                else if (e.key === "End") seekTo(1);
                else return;
                e.preventDefault();
                e.stopPropagation();
              }}
              className="group/bar relative mx-1 h-6 min-w-8 flex-1 cursor-pointer touch-none rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8fc6ff]"
            >
              <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-white/25">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: ACCENT }} />
              </div>
              <span className="absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] bg-white shadow" style={{ left: `${pct}%` }} />
              {hover !== null && duration ? <Preview hover={hover} duration={duration} sprite={video?.sprite ?? null} /> : null}
            </div>

            {/* Sound: the speaker button opens a small bar with the volume line and a mute switch. */}
            <div ref={volRef} className="relative hidden @[34rem]:block">
              <button type="button" onClick={() => setVol((v) => !v)} aria-label={labels.volume} title={labels.volume} aria-haspopup="true" aria-expanded={vol} className={square}>
                <MuteIcon muted={muted || volume === 0} />
              </button>
              {vol ? (
                <div className="absolute bottom-10 left-1/2 z-10 flex w-44 -translate-x-1/2 items-center gap-1 rounded-[12px] border border-white/15 bg-ink/95 px-1.5 py-1 shadow-lift">
                  <button type="button" onClick={toggleMute} aria-label={muted ? labels.unmute : labels.mute} title={muted ? labels.unmute : labels.mute} className={square}>
                    <MuteIcon muted={muted || volume === 0} />
                  </button>
                  <VolumeLine value={muted ? 0 : volume} onChange={changeVolume} label={labels.volume} className="min-w-0 flex-1" />
                </div>
              ) : null}
            </div>

            <div ref={menuRef} className="relative hidden @[34rem]:block">
              <button type="button" onClick={() => setMenu((v) => !v)} aria-label={labels.speed} title={labels.speed} aria-haspopup="menu" aria-expanded={menu} className={`${square} label w-auto min-w-8 px-1.5 tabular-nums`}>
                {rateText(rate)}
              </button>
              {menu ? (
                <ul role="menu" className="absolute bottom-10 right-0 z-10 w-24 overflow-hidden rounded-[12px] border border-white/15 bg-ink/95 py-1 shadow-lift">
                  {RATES.map((r) => (
                    <li key={r} role="none">
                      <button type="button" role="menuitemradio" aria-checked={r === rate} onClick={() => chooseRate(r)} className="label flex w-full items-center justify-between px-3 py-1.5 text-left tabular-nums text-white/90 hover:bg-white/10">
                        {rateText(r)}
                        {r === rate ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: ACCENT }} /> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {/* Narrow players keep only play, time, seek line and full screen; the rest sits behind a three dot button. */}
            <div ref={moreRef} className="relative @[34rem]:hidden">
              <button type="button" onClick={() => setMore((v) => !v)} aria-label={labels.more} aria-haspopup="menu" aria-expanded={more} className={square}>
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.9" />
                  <circle cx="12" cy="12" r="1.9" />
                  <circle cx="19" cy="12" r="1.9" />
                </svg>
              </button>
              {more ? (
                <div role="menu" className="absolute bottom-10 right-0 z-10 w-52 space-y-2 rounded-[12px] border border-white/15 bg-ink/95 p-2 text-white shadow-lift">
                  <div className="flex gap-2">
                    <button type="button" role="menuitem" onClick={() => seekBy(-10)} aria-label={labels.back} title={labels.back} className={`${square} ${solid} flex-1`}>
                      <SkipIcon dir="back" />
                    </button>
                    <button type="button" role="menuitem" onClick={() => seekBy(10)} aria-label={labels.forward} title={labels.forward} className={`${square} ${solid} flex-1`}>
                      <SkipIcon dir="fwd" />
                    </button>
                    <button type="button" role="menuitem" onClick={toggleMute} aria-label={muted ? labels.unmute : labels.mute} title={muted ? labels.unmute : labels.mute} className={`${square} ${solid} flex-1`}>
                      <MuteIcon muted={muted || volume === 0} />
                    </button>
                  </div>
                  <div>
                    <p className="label px-1 text-white/60">{labels.volume}</p>
                    <VolumeLine value={muted ? 0 : volume} onChange={changeVolume} label={labels.volume} className="w-full" />
                  </div>
                  <div>
                    <p className="label px-1 pb-1 text-white/60">{labels.speed}</p>
                    <div className="grid grid-cols-4 gap-1">
                      {RATES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          role="menuitemradio"
                          aria-checked={r === rate}
                          onClick={() => {
                            chooseRate(r);
                            setMore(false);
                          }}
                          className={`label rounded-[6px] px-1 py-1.5 tabular-nums ${r === rate ? "text-ink" : "text-white/90 hover:bg-white/10"}`}
                          style={r === rate ? { background: ACCENT } : undefined}
                        >
                          {rateText(r)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* A bigger view inside the page (desktop), and the browser's full screen. */}
            <button type="button" onClick={() => setBig((v) => !v)} aria-label={big ? labels.shrink : labels.expand} title={big ? labels.shrink : labels.expand} aria-pressed={big} className={`${square} max-dt:hidden`}>
              <svg {...icon}>{big ? <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /> : <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />}</svg>
            </button>
            {canFull ? (
              <button type="button" onClick={fullscreen} aria-label={labels.fullscreen} title={labels.fullscreen} className={square}>
                <svg {...icon}>
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                </svg>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div ref={wrapRef} className={`${wrapClassName} ${active && big ? wrapPlayingClassName : ""}`} style={wrapStyle}>
      {/* On desktop a dimmed backdrop takes the page behind the card. It sits in <body>, because the card's box is moved by an animation and would trap a fixed layer. */}
      {active && big && backdrop
        ? createPortal(<button type="button" tabIndex={-1} aria-hidden="true" onClick={stop} className="fixed inset-0 z-[9] hidden cursor-default bg-ink/85 dt:block" />, document.body)
        : null}
      {/* The card is a thin glass frame around the picture. Full screen lifts it out of the page, but it still inherits
          pointer-events from the hero scene it sits in (which is "none" whenever that scene is dimmed), so the card
          sets pointer-events back on itself in full screen; without it the controls cannot be clicked. */}
      <div ref={cardRef} className={`relative overflow-hidden ${active && !overlay ? "rounded-[16px]" : "rounded-[22px] bg-[#0b2a5c] ring-1 ring-white/25"} [&:fullscreen]:pointer-events-auto [&:fullscreen]:rounded-none [&:fullscreen]:bg-black ${className}`} {...(overlay ? {} : interact)}
      >
        {/* The picture area is exactly 16:9, so an ordinary video fills it with no bars. */}
        <div className={`relative ${active && !overlay ? "" : "m-1.5"} aspect-video overflow-hidden rounded-[16px] bg-ink [:fullscreen_&]:absolute [:fullscreen_&]:inset-0 [:fullscreen_&]:m-0 [:fullscreen_&]:aspect-auto [:fullscreen_&]:rounded-none`}>
          {!active || overlay ? (
            <>
              {poster}
              {video && !failed ? (
                <button type="button" onClick={() => {
                    setOverlay(window.matchMedia("(max-width: 50.6249rem)").matches);
                    setStarted(true);
                  }} aria-label={labels.play} className="group absolute inset-0 flex cursor-pointer items-center justify-center">
                  <PlayDot />
                </button>
              ) : (
                // No video set yet (or it could not load): the button leads to the course page instead.
                <a href={fallbackHref} aria-label={title} className="group absolute inset-0 flex items-center justify-center">
                  <PlayDot />
                </a>
              )}
            </>
          ) : (
            playerUi
          )}
        </div>
      </div>
      {/* Phone: the playing video takes the whole screen (portrait); the 16:9 picture sits in the middle on black. The full screen button turns it landscape. */}
      {active && overlay
        ? createPortal(
            <div ref={overlayRef} className="fixed inset-0 z-[60] flex items-center justify-center overscroll-none bg-ink/85 px-2 [&:fullscreen]:pointer-events-auto [&:fullscreen]:z-auto [&:fullscreen]:bg-black [&:fullscreen]:px-0" {...interact}>
              {/* Popping up over the page and growing to the full width; no frame around the picture. */}
              <div className="pop-in video-glow w-[min(100%,calc((100dvh-1rem)*16/9))] rounded-[16px] [:fullscreen_&]:h-full [:fullscreen_&]:w-full [:fullscreen_&]:rounded-none [:fullscreen_&]:bg-black [:fullscreen_&]:p-0 [:fullscreen_&]:shadow-none [:fullscreen_&]:ring-0">
                {/* No clipping here, so the phone's three dot menu may reach above the picture. */}
                <div className="relative aspect-video rounded-[16px] bg-ink [:fullscreen_&]:aspect-auto [:fullscreen_&]:h-full [:fullscreen_&]:rounded-none">{playerUi}</div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** A volume line: amber up to the level, a white handle; click or drag, or use the arrow keys. */
function VolumeLine({ value, onChange, label, className = "" }: { value: number; onChange: (v: number) => void; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const at = (e: ReactPointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (r && r.width) onChange(clamp((e.clientX - r.left) / r.width, 0, 1));
  };
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = true;
        at(e);
      }}
      onPointerMove={(e) => drag.current && at(e)}
      onPointerUp={() => (drag.current = false)}
      onPointerCancel={() => (drag.current = false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange(value - 0.1);
        else if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange(value + 0.1);
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
      className={`relative h-6 shrink-0 cursor-pointer touch-none rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8fc6ff] ${className}`}
    >
      <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-white/25">
        <div className="h-full rounded-full" style={{ width: `${value * 100}%`, background: ACCENT }} />
      </div>
      <span className="absolute top-1/2 h-3 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] bg-white shadow" style={{ left: `${value * 100}%` }} />
    </div>
  );
}

function SkipIcon({ dir }: { dir: "back" | "fwd" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[18px] w-[18px]">
      <path d={dir === "back" ? "M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4.5v4.5H8" : "M20.5 12a8.5 8.5 0 1 1-2.6-6.1M20.5 4.5v4.5H16"} />
      <text x="12" y="15.2" textAnchor="middle" fontSize="7.2" fontWeight="700" fill="currentColor" stroke="none">
        10
      </text>
    </svg>
  );
}

function MuteIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[18px] w-[18px]">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" />
      {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7m2.5-9.5a9 9 0 0 1 0 12" />}
    </svg>
  );
}

/** The tag above the seek bar: the time under the pointer, with a small frame of the video when a preview sheet exists. */
function Preview({ hover, duration, sprite }: { hover: number; duration: number; sprite: VideoSource["sprite"] }) {
  const at = hover * duration;
  const shown = sprite ? Math.min(sprite.frames - 1, Math.floor(at / sprite.interval)) : 0;
  const half = sprite ? sprite.tw / 2 : 28;
  return (
    <span
      className="pointer-events-none absolute bottom-full z-10 mb-1.5 flex -translate-x-1/2 flex-col items-center gap-1"
      // Kept inside the card: the tag never reaches past either end of the bar.
      style={{ left: `clamp(${half}px, ${hover * 100}%, calc(100% - ${half}px))` }}
    >
      {sprite ? (
        <span
          className="block overflow-hidden rounded-[8px] bg-ink ring-1 ring-white/30 shadow-lift"
          style={{
            width: sprite.tw,
            height: sprite.th,
            backgroundImage: `url(${sprite.url})`,
            backgroundSize: `${sprite.cols * sprite.tw}px ${sprite.rows * sprite.th}px`,
            backgroundPosition: `-${(shown % sprite.cols) * sprite.tw}px -${Math.floor(shown / sprite.cols) * sprite.th}px`,
          }}
        />
      ) : null}
      <span className="label rounded-[6px] bg-ink/85 px-2 py-0.5 tabular-nums text-white ring-1 ring-white/15">{clock(at)}</span>
    </span>
  );
}

function PlayDot() {
  return (
    <span className="play-pulse flex h-20 w-20 items-center justify-center rounded-full bg-play text-white shadow-[0_0_34px_rgb(46_94_240/0.65)] ring-2 ring-white/70 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-110">
      <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7" fill="currentColor" aria-hidden="true">
        <path d="M7 4.5v15l13-7.5z" />
      </svg>
    </span>
  );
}
