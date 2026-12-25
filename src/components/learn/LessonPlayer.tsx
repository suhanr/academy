"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent } from "react";
import { HeroMotion } from "@/components/art/HeroMotion";
import { formatNumber } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { setPlayerTime } from "@/lib/player-clock";
import { Controls } from "./player/Controls";
import type { PlayerLabels } from "./player/labels";
import { PlaybackSession, type StopReason } from "./player/session";
import { loadLibrary, needsNative, openSource } from "./player/source";
import { guardWatermark } from "./player/watermark";

type Notice = { why: StopReason | "mark"; minutes?: number };
type LockableOrientation = ScreenOrientation & { lock?: (to: string) => Promise<void> };

const SAVE_EVERY_MS = 15_000;
const never = () => () => undefined;

type Props = {
  videoId: string;
  lessonId: string;
  title: string;
  lang: Lang;
  /** Shown before the video is loaded. */
  durationSec?: number | null;
  startAt: number;
  /** The viewer's name and email, moving over the picture so that a leaked recording says whose it is. */
  watermark: string;
  /** Omitted on the public free-preview page, where nothing is saved. */
  savePosition?: (positionSec: number) => Promise<unknown>;
  onEnded?: () => Promise<unknown>;
  labels: PlayerLabels;
};

/**
 * The lesson's video. Nothing is loaded until the student presses play: that asks for a playback
 * grant, which stops the account's other players (see src/server/video/grants.ts). When the player
 * has to stop, the stream is taken apart and the place is kept, so every way back is the same.
 */
export function LessonPlayer(props: Props) {
  // A lesson refresh sends new props all the time; only another video starts the player over.
  return <Player key={props.videoId} {...props} />;
}

function Player({ lessonId, title, lang, durationSec, startAt, watermark, savePosition, onEnded, labels }: Props) {
  const wrapper = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<PlaybackSession | null>(null);
  const closeSource = useRef<(() => void) | null>(null);
  const guard = useRef<ReturnType<typeof guardWatermark> | null>(null);
  const run = useRef(0);
  const position = useRef<number | null>(null);
  const savedAt = useRef(-1);
  const nudge = useRef<{ to: number; timer: number } | null>(null);
  const sleep = useRef(0);
  const tap = useRef({ hidden: false, mouse: true, at: 0 });
  const callbacks = useRef({ savePosition, onEnded });

  const [started, setStarted] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [slow, setSlow] = useState(false);
  const [time, setTime] = useState(startAt);
  const [duration, setDuration] = useState(durationSec ?? 0);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [awake, setAwake] = useState(true);
  const [full, setFull] = useState(false);
  const online = useSyncExternalStore(watchNetwork, () => navigator.onLine, () => true);
  const nativeFull = useSyncExternalStore(never, () => Boolean(document.fullscreenEnabled), () => false);

  useEffect(() => {
    callbacks.current = { savePosition, onEnded };
  }, [savePosition, onEnded]);

  const save = useCallback(() => {
    const at = Math.floor(video.current?.currentTime ?? 0);
    if (at <= 0 || at === savedAt.current) return;
    savedAt.current = at;
    void callbacks.current.savePosition?.(at).catch(() => undefined);
  }, []);

  /** Takes the stream apart; the place in the video is kept. */
  const stop = useCallback((why?: Notice) => {
    run.current += 1;
    session.current?.close();
    session.current = null;
    closeSource.current?.();
    closeSource.current = null;
    setPlaying(false);
    setWaiting(false);
    if (why) setNotice(why);
  }, []);

  useEffect(() => {
    void loadLibrary().catch(() => undefined);
    const el = video.current;
    const leave = () => void document.exitPictureInPicture?.().catch(() => undefined);
    el?.addEventListener("enterpictureinpicture", leave);
    return () => {
      el?.removeEventListener("enterpictureinpicture", leave);
      stop();
      setPlayerTime(null);
    };
  }, [stop]);

  const start = useCallback(async () => {
    const el = video.current;
    if (!el) return;
    stop();
    const mine = ++run.current;
    setNotice(null);
    setStarted(true);
    setWaiting(true);
    // Inside the click: Safari only allows sound when play() is called here, even with nothing to play yet.
    void el.play().catch(() => undefined);
    const failed = () => {
      if (mine === run.current) stop({ why: "error" });
    };
    try {
      const native = await needsNative();
      if (mine !== run.current) return;
      const own = new PlaybackSession(
        lessonId,
        native,
        (why, retryAfterSec) => {
          if (mine === run.current) stop({ why, minutes: Math.max(1, Math.ceil((retryAfterSec ?? 0) / 60)) });
        },
        // hls.js puts the new token into its next request; the iPhone's own player has to open the stream again.
        native ? () => void open() : undefined,
      );
      session.current = own;
      if (!(await own.start()) || mine !== run.current) return;
      const total = own.durationSec ?? 0;
      if (total) setDuration(total);
      position.current ??= startAt > 5 && (!total || startAt < total - 10) ? startAt : 0;
      const open = async () => {
        closeSource.current?.();
        closeSource.current = null;
        const close = await openSource(el, own, position.current ?? 0, failed);
        if (mine !== run.current) return close();
        closeSource.current = close;
        await el.play().catch(() => undefined);
      };
      await open();
    } catch {
      failed();
    }
  }, [lessonId, startAt, stop]);

  const toggle = useCallback(() => {
    const el = video.current;
    if (!el) return;
    if (!session.current) void start();
    else if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  }, [start]);

  /** Saves on both sides of a jump, so that the time really watched before it still counts. */
  const jump = useCallback(
    (to: number) => {
      const el = video.current;
      if (!el) return;
      setTime(to);
      if (!session.current) {
        position.current = to;
        return void start();
      }
      save();
      el.currentTime = to;
    },
    [save, start],
  );

  const nudgeBy = useCallback(
    (sec: number) => {
      const el = video.current;
      if (!el || !session.current) return;
      const to = Math.min(Math.max(0, (nudge.current?.to ?? el.currentTime) + sec), Math.max(0, duration - 1));
      window.clearTimeout(nudge.current?.timer);
      setTime(to);
      nudge.current = {
        to,
        timer: window.setTimeout(() => {
          nudge.current = null;
          jump(to);
        }, 250),
      };
    },
    [duration, jump],
  );

  const changeRate = (r: number) => {
    setRate(r);
    if (video.current) video.current.playbackRate = r;
  };
  const changeVolume = (v: number) => {
    const el = video.current;
    if (!el) return;
    el.muted = v === 0;
    if (v > 0) el.volume = v;
  };
  const mute = useCallback(() => {
    if (video.current) video.current.muted = !video.current.muted;
  }, []);

  const toggleFull = useCallback(() => {
    if (!document.fullscreenEnabled) setFull((v) => !v); // iPhone: the player fills the page instead, with the name still on it
    else if (document.fullscreenElement) void document.exitFullscreen();
    else {
      const turn = () => (screen.orientation as LockableOrientation | undefined)?.lock?.("landscape");
      void wrapper.current?.requestFullscreen().then(turn).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === wrapper.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    if (!full || nativeFull) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [full, nativeFull]);

  // The name over the picture. Without it there is no playback.
  useEffect(() => {
    if (!started || !wrapper.current || !video.current) return;
    const el = video.current;
    guard.current = guardWatermark(wrapper.current, el, watermark, () => {
      if (el.paused) return;
      el.pause();
      setNotice({ why: "mark" });
    });
    return () => {
      guard.current?.destroy();
      guard.current = null;
    };
  }, [started, watermark]);

  // While it plays: keep the grant alive, and remember the place every 15 seconds.
  useEffect(() => {
    if (!playing) return;
    const beat = setInterval(() => session.current?.beat(), 5000);
    const saver = setInterval(save, SAVE_EVERY_MS);
    const hidden = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(beat);
      clearInterval(saver);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [playing, save]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [waiting]);

  // The controls leave a moment after the last movement.
  const wake = useCallback(() => {
    setAwake(true);
    window.clearTimeout(sleep.current);
    // Somebody using the keyboard keeps the button they are on.
    sleep.current = window.setTimeout(() => setAwake(wrapper.current?.querySelector(":focus-visible") != null), 2500);
  }, []);
  useEffect(() => () => window.clearTimeout(sleep.current), []);
  const barShown = awake || !playing || waiting;

  // Keys work when the player has the focus, and also when nothing on the page has it.
  const onKey = useCallback(
    (e: KeyboardEvent | ReactKeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !session.current) return;
      const onButton = (e.target as HTMLElement).closest("button,input,a") !== null;
      const actions: Record<string, () => void> = {
        ...(onButton ? {} : { " ": toggle }),
        ArrowLeft: () => nudgeBy(-10),
        ArrowRight: () => nudgeBy(10),
        f: toggleFull,
        m: mute,
      };
      const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action || (e.target as HTMLElement).closest("input")) return;
      e.preventDefault();
      wake();
      action();
    },
    [mute, nudgeBy, toggle, toggleFull, wake],
  );
  useEffect(() => {
    const onPage = (e: KeyboardEvent) => {
      if (e.target === document.body) onKey(e);
      if (e.key === "Escape" && !document.fullscreenEnabled) setFull(false);
    };
    document.addEventListener("keydown", onPage);
    return () => document.removeEventListener("keydown", onPage);
  }, [onKey]);

  /** A mouse click plays or pauses. A finger first brings the controls; two quick taps jump 10 seconds. */
  const onPicture = (e: MouseEvent<HTMLElement>) => {
    if (!started) return void start();
    if (tap.current.mouse) return toggle();
    const { left, width } = e.currentTarget.getBoundingClientRect();
    const side = (e.clientX - left) / width;
    const twice = e.timeStamp - tap.current.at < 300;
    tap.current.at = twice ? 0 : e.timeStamp;
    if (twice && side < 0.4) nudgeBy(-10);
    else if (twice && side > 0.6) nudgeBy(10);
    else if (tap.current.hidden) wake();
    else setAwake(false);
  };

  const status = notice ? "" : !online && waiting ? labels.offline : slow ? labels.slow : waiting ? labels.loading : "";

  return (
    <div
      ref={wrapper}
      tabIndex={-1}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={onKey}
      onPointerDownCapture={(e) => {
        tap.current.hidden = !barShown;
        tap.current.mouse = e.pointerType === "mouse";
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse") wake();
      }}
      onFocus={wake}
      className={`@container overflow-hidden bg-[#04122b] outline-none ${full && !nativeFull ? "fixed inset-0 z-50 h-dvh w-full" : "relative aspect-video w-full"} ${barShown ? "" : "cursor-none"}`}
    >
      <video
        ref={video}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        controlsList="nodownload noremoteplayback"
        aria-label={title}
        className="absolute inset-0 h-full w-full object-contain"
        onPlay={(e) => {
          if (guard.current?.check() === false) {
            e.currentTarget.pause();
            setNotice({ why: "mark" });
            return;
          }
          setNotice(null);
          setPlaying(true);
          wake();
          session.current?.beat();
        }}
        onPause={() => {
          setPlaying(false);
          save();
        }}
        onWaiting={() => setWaiting(true)}
        onSeeking={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onSeeked={() => {
          setWaiting(false);
          save();
        }}
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) setDuration(e.currentTarget.duration);
        }}
        onLoadedMetadata={(e) => {
          e.currentTarget.playbackRate = rate;
        }}
        onTimeUpdate={(e) => {
          if (!session.current || e.currentTarget.readyState === 0) return;
          position.current = e.currentTarget.currentTime;
          setPlayerTime(position.current);
          if (!nudge.current) setTime(position.current);
        }}
        onVolumeChange={(e) => setVolume(e.currentTarget.muted ? 0 : e.currentTarget.volume)}
        onEnded={() => void callbacks.current.onEnded?.().catch(() => undefined)}
      />

      <div aria-hidden="true" onClick={onPicture} className={`absolute inset-0 touch-manipulation ${barShown ? "cursor-pointer" : "cursor-none"}`}>
        {started ? null : (
          <>
            <HeroMotion mini />
            <p className="jost absolute inset-x-6 top-1/2 -translate-y-[70%] text-center text-[24px] font-medium! text-white @2xl:text-[44px]">{title}</p>
          </>
        )}
      </div>

      {waiting && !notice ? <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : null}
      <p role="status" className={`pointer-events-none absolute inset-x-4 top-[calc(50%+2.25rem)] text-center text-[15px] text-white [text-shadow:0_0_6px_#010916] ${slow || !online ? "" : "sr-only"}`}>
        {status}
      </p>

      {/* Only the bar itself takes clicks: on a phone the shade above it covers much of the picture. */}
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-[3] bg-[linear-gradient(transparent,rgb(1_9_22/0.9))] pt-10 transition-opacity duration-300 motion-reduce:transition-none ${barShown ? "[&>*]:pointer-events-auto" : "opacity-0"}`}>
        <Controls
          labels={labels}
          lang={lang}
          idle={!started}
          playing={playing}
          time={time}
          duration={duration}
          rate={rate}
          volume={volume}
          full={full}
          onToggle={toggle}
          onSeek={jump}
          onNudge={nudgeBy}
          onRate={changeRate}
          onMute={mute}
          onVolume={changeVolume}
          onFull={toggleFull}
        />
      </div>

      {notice ? (
        <div role="alert" className="absolute inset-0 z-[4] grid place-items-center overflow-y-auto bg-ink/90 p-4 text-center text-white">
          <div className="max-w-md">
            <p className="text-[16px] leading-relaxed @2xl:text-[19px]">{labels[notice.why].replace("{min}", formatNumber(notice.minutes ?? 1, lang))}</p>
            {notice.why === "login" ? (
              <Link href="/login" className="btn-light mt-3 @2xl:mt-5">
                {labels.loginLink}
              </Link>
            ) : (
              <button type="button" onClick={toggle} className="btn-light mt-3 cursor-pointer @2xl:mt-5">
                {notice.why === "elsewhere" ? labels.here : notice.why === "mark" ? labels.play : labels.retry}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function watchNetwork(change: () => void): () => void {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}
