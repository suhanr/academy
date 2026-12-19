"use client";

import { useState, type ReactNode } from "react";

/**
 * The hero's video card: a poster with a round play button. The YouTube player only loads after
 * a click, so the page stays light and nothing plays by itself.
 */
export function VideoCard({
  embedUrl,
  fallbackHref,
  title,
  playLabel,
  poster,
  className = "",
  idleClassName = "",
  playingClassName = "",
}: {
  embedUrl: string | null;
  fallbackHref: string;
  title: string;
  playLabel: string;
  poster: ReactNode;
  className?: string;
  /** Extra classes while the poster shows, and once the video plays (e.g. a see-through card that grows on play). */
  idleClassName?: string;
  playingClassName?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const active = playing && !!embedUrl;
  return (
    <div className={`relative overflow-hidden rounded-[20px] bg-ink ${className} ${active ? playingClassName : idleClassName}`}>
      {playing && embedUrl ? (
        <iframe
          src={embedUrl}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <>
          {poster}
          {embedUrl ? (
            <button type="button" onClick={() => setPlaying(true)} aria-label={playLabel} className="group absolute inset-0 flex cursor-pointer items-center justify-center">
              <PlayDot />
            </button>
          ) : (
            // No video set yet: the button leads to the course page instead.
            <a href={fallbackHref} aria-label={title} className="group absolute inset-0 flex items-center justify-center">
              <PlayDot />
            </a>
          )}
        </>
      )}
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
