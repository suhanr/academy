"use client";

import { useEffect, useState } from "react";

/**
 * A small "back to top" button, styled like the story's "jump to the video" button, in the lower right. It shows once you have scrolled a screen or so down, and stays
 * hidden while the home page's phone story is still playing (that has its own "jump to the video" button there).
 */
export function ScrollToTop({ label }: { label: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const story = document.querySelector<HTMLElement>(".story-track");
      const inStory = !!story && story.offsetParent !== null && story.getBoundingClientRect().bottom > window.innerHeight;
      setShow(window.scrollY > window.innerHeight * 0.8 && !inStory);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const toTop = () => {
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label={label}
      tabIndex={show ? 0 : -1}
      className={`to-top label no-print fixed bottom-5 right-5 z-40 border border-white/40 bg-ink/85 px-3 py-2 text-white/90 shadow-[0_6px_24px_rgb(1_9_22/0.3)] backdrop-blur-sm transition-[opacity,transform] duration-300 hover:bg-ink hover:text-white ${show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}
    >
      {label} ↑
    </button>
  );
}
