"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LearnResult } from "@/server/learning/actions";

type Labels = { fullscreen: string; error: string };

// Client component: strings come from the server page. The HLS stream is AES-encrypted; its key
// and segments are only served to signed-in, enrolled students (see /api/stream).
export function LessonPlayer({
  src,
  startAt,
  watermark,
  savePosition,
  onEnded,
  labels,
}: {
  src: string;
  startAt: number;
  /** The viewer's identity, drawn faintly over the picture to discourage screen-recording leaks. */
  watermark: string;
  /** Omitted on the public free-preview page, where nothing is saved. */
  savePosition?: (positionSec: number) => Promise<LearnResult>;
  onEnded?: () => Promise<LearnResult>;
  labels: Labels;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [mark, setMark] = useState({ top: 12, left: 12 });
  const canFullscreen = useSyncExternalStore(
    () => () => undefined,
    () => document.fullscreenEnabled,
    () => false,
  );

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let hls: { destroy(): void } | null = null;
    let cancelled = false;

    async function setup(media: HTMLVideoElement) {
      const { default: Hls } = await import("hls.js");
      if (cancelled) return;
      if (Hls.isSupported()) {
        const instance = new Hls({ maxBufferLength: 30 });
        hls = instance;
        instance.on(Hls.Events.ERROR, (_e, data) => {
          if (data.fatal) setFailed(true);
        });
        instance.loadSource(src);
        instance.attachMedia(media);
      } else if (media.canPlayType("application/vnd.apple.mpegurl")) {
        media.src = src;
      } else {
        setFailed(true);
      }
    }
    void setup(el);

    const onMeta = () => {
      if (startAt > 5 && Number.isFinite(el.duration) && startAt < el.duration - 10) el.currentTime = startAt;
    };
    el.addEventListener("loadedmetadata", onMeta);
    return () => {
      cancelled = true;
      el.removeEventListener("loadedmetadata", onMeta);
      hls?.destroy();
    };
  }, [src, startAt]);

  // Remember the position every 15 s while playing, and when pausing.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const save = () => {
      if (savePosition && el.currentTime > 0) void savePosition(el.currentTime).catch(() => undefined);
    };
    const timer = setInterval(() => {
      if (!el.paused) save();
    }, 15_000);
    const ended = () => {
      if (onEnded) void onEnded().catch(() => undefined);
    };
    el.addEventListener("pause", save);
    el.addEventListener("ended", ended);
    return () => {
      clearInterval(timer);
      el.removeEventListener("pause", save);
      el.removeEventListener("ended", ended);
    };
  }, [savePosition, onEnded]);

  // Move the watermark now and then so it cannot be cropped out of a recording.
  useEffect(() => {
    const timer = setInterval(() => setMark({ top: 8 + Math.random() * 72, left: 6 + Math.random() * 56 }), 20_000);
    return () => clearInterval(timer);
  }, []);

  function goFullscreen() {
    void wrapper.current?.requestFullscreen?.().catch(() => undefined);
  }

  return (
    <div ref={wrapper} className="relative overflow-hidden rounded-xl bg-black" onContextMenu={(e) => e.preventDefault()}>
      <video
        ref={video}
        controls
        playsInline
        disablePictureInPicture
        controlsList="nodownload nofullscreen noremoteplayback"
        className="aspect-video w-full bg-black"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute select-none text-xs font-medium text-white/30 transition-all duration-1000"
        style={{ top: `${mark.top}%`, left: `${mark.left}%` }}
      >
        {watermark}
      </span>
      {canFullscreen ? (
        <button
          type="button"
          onClick={goFullscreen}
          className="absolute right-3 top-3 rounded-md bg-black/50 px-2 py-1 text-xs text-white hover:bg-black/70"
        >
          {labels.fullscreen}
        </button>
      ) : null}
      {failed ? (
        <p role="alert" className="absolute inset-x-0 bottom-0 bg-red-700 p-3 text-center text-sm text-white">
          {labels.error}
        </p>
      ) : null}
    </div>
  );
}
