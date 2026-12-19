"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { loadYouTubeApi, YT_STATE, type YTPlayer } from "@/lib/youtube-api";

export type VideoCardLabels = {
  play: string;
  pause: string;
  mute: string;
  unmute: string;
  fullscreen: string;
  close: string;
  seek: string;
};

const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

/**
 * The hero's video card: a poster with a round play button. Nothing from YouTube loads until a click.
 * Then the video plays under the site's own controls (play, seek, sound, fullscreen), and on desktop the
 * card grows to the middle of the hero over a dimmed backdrop. Esc, the close button or a click outside
 * brings it back.
 */
export function VideoCard({
  videoId,
  fallbackHref,
  title,
  labels,
  poster,
  className = "",
  wrapClassName = "",
  wrapPlayingClassName = "",
  wrapStyle,
}: {
  videoId: string | null;
  fallbackHref: string;
  title: string;
  labels: VideoCardLabels;
  poster: ReactNode;
  /** Classes of the card itself. */
  className?: string;
  /** Classes of the box around the card, and the extra ones while the video plays (used to move and grow it on desktop). */
  wrapClassName?: string;
  wrapPlayingClassName?: string;
  wrapStyle?: CSSProperties;
}) {
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [canFull, setCanFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const active = started && !!videoId && !failed;

  const stop = useCallback(() => {
    setStarted(false);
    setReady(false);
    setPaused(true);
    setTime(0);
    if (document.fullscreenElement) void document.exitFullscreen?.();
  }, []);

  // Create the player after the click and drop it when the card closes.
  useEffect(() => {
    if (!active || !videoId || !mountRef.current) return;
    let gone = false;
    let timer = 0;
    const host = document.createElement("div");
    mountRef.current.appendChild(host);
    loadYouTubeApi()
      .then((YT) => {
        if (gone) return;
        player.current = new YT.Player(host, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, playsinline: 1, cc_load_policy: 0 },
          events: {
            onReady: (e) => {
              if (gone) return;
              setReady(true);
              setDuration(e.target.getDuration());
              setMuted(e.target.isMuted());
              e.target.playVideo();
            },
            onStateChange: (e) => {
              if (gone) return;
              if (e.data === YT_STATE.ENDED) stop();
              else setPaused(e.data !== YT_STATE.PLAYING && e.data !== YT_STATE.BUFFERING);
              if (e.data === YT_STATE.PLAYING) setDuration(e.target.getDuration());
            },
            onError: () => {
              if (!gone) setFailed(true);
            },
          },
        });
        timer = window.setInterval(() => {
          const p = player.current;
          if (p && typeof p.getCurrentTime === "function") setTime(p.getCurrentTime());
        }, 250);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      window.clearInterval(timer);
      try {
        player.current?.destroy();
      } catch {
        /* the iframe is already gone */
      }
      player.current = null;
      host.remove();
    };
  }, [active, videoId, stop]);

  useEffect(() => {
    // Fullscreen is not offered on every phone browser; hide the button where it is missing.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanFull(!!document.fullscreenEnabled);
  }, []);

  // Esc closes the card.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, stop]);

  const toggle = () => {
    const p = player.current;
    if (!p || !ready) return;
    if (paused) p.playVideo();
    else p.pauseVideo();
  };
  const toggleMute = () => {
    const p = player.current;
    if (!p) return;
    if (muted) p.unMute();
    else p.mute();
    setMuted(!muted);
  };
  const seek = (v: number) => {
    player.current?.seekTo(v, true);
    setTime(v);
  };
  const fullscreen = () => {
    const el = cardRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const idle = !active;
  return (
    <div className={`${wrapClassName} ${active ? wrapPlayingClassName : ""}`} style={wrapStyle}>
      {/* On desktop a dimmed backdrop takes the page behind the card. It sits in <body>, because the card's box is moved by an animation and would trap a fixed layer. */}
      {active
        ? createPortal(<button type="button" tabIndex={-1} aria-hidden="true" onClick={stop} className="fixed inset-0 z-[9] hidden cursor-default bg-ink/80 backdrop-blur-[2px] dt:block" />, document.body)
        : null}
      <div ref={cardRef} className={`relative overflow-hidden rounded-[20px] bg-ink ${className}`}>
        {idle ? (
          <>
            {poster}
            {videoId && !failed ? (
              <button type="button" onClick={() => setStarted(true)} aria-label={labels.play} className="group absolute inset-0 flex cursor-pointer items-center justify-center">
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
          <>
            <div ref={mountRef} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" role="region" aria-label={title} />
            {/* A clear layer over the video: a click plays or pauses, and YouTube's own buttons never show. */}
            <button type="button" onClick={toggle} aria-label={paused ? labels.play : labels.pause} className="absolute inset-0 cursor-pointer">
              {ready && paused ? (
                <span className="absolute left-1/2 top-1/2 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-play text-white shadow-[0_0_34px_rgb(46_94_240/0.65)] ring-2 ring-white/70">
                  <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7" fill="currentColor" aria-hidden="true">
                    <path d="M7 4.5v15l13-7.5z" />
                  </svg>
                </span>
              ) : null}
              {!ready ? <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : null}
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(transparent,rgb(1_9_22/0.8))]" />
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 px-3 pb-2.5 text-white">
              <button type="button" onClick={toggle} aria-label={paused ? labels.play : labels.pause} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/15">
                {paused ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                    <path d="M7 4.5v15l13-7.5z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                    <path d="M6 4.5h4v15H6zm8 0h4v15h-4z" />
                  </svg>
                )}
              </button>
              <span className="label w-[3.2rem] shrink-0 tabular-nums text-white/85">{clock(time)}</span>
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(duration))}
                step={1}
                value={Math.min(Math.floor(time), Math.max(1, Math.floor(duration)))}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label={labels.seek}
                className="video-seek min-w-0 flex-1"
                style={{ ["--p" as string]: `${duration ? Math.min(100, (time / duration) * 100) : 0}%` }}
              />
              <span className="label hidden w-[3.2rem] shrink-0 text-right tabular-nums text-white/60 tb:inline">{clock(duration)}</span>
              <button type="button" onClick={toggleMute} aria-label={muted ? labels.unmute : labels.mute} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/15">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" />
                  {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7m2.5-9.5a9 9 0 0 1 0 12" />}
                </svg>
              </button>
              {canFull ? (
                <button type="button" onClick={fullscreen} aria-label={labels.fullscreen} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/15">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5" />
                  </svg>
                </button>
              ) : null}
            </div>
            <button type="button" onClick={stop} aria-label={labels.close} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-ink/60 text-white backdrop-blur-sm hover:bg-ink/85">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </>
        )}
      </div>
    </div>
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
