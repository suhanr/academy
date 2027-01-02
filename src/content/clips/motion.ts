import type { ClipFile } from ".";
import cut from "./motion-cut.jpg";
import raw from "./motion-raw.jpg";
import reel from "./motion-reel.jpg";
import story from "./motion-story.jpg";

const clip = (video: URL, poster: { src: string }): ClipFile => ({ video: video.pathname, poster: poster.src });

/** Motion graphics made for the two video modules. Silent; drawn in code, frame by frame. */
export const MOTION = {
  /** A small honey brand's film in five shots, 16:9, 15 s. */
  story: clip(new URL("./motion-story.mp4", import.meta.url), story),
  /** A talk as the phone recorded it, 16:9, 15.2 s. */
  raw: clip(new URL("./motion-raw.mp4", import.meta.url), raw),
  /** The same talk edited, 16:9 and 9:16, 10 s. */
  cut: clip(new URL("./motion-cut.mp4", import.meta.url), cut),
  reel: clip(new URL("./motion-reel.mp4", import.meta.url), reel),
};

/** What is said in `raw` and for how many seconds, in the order of the film. `waste`: what an editor takes out. */
export const RAW_WORDS: { w: string; s: number; waste?: boolean }[] = [
  { w: "উম...", s: 0.9, waste: true }, { w: "আজকে...", s: 0.7, waste: true }, { w: "আজকে একটা কথা বলব", s: 1.7, waste: true }, { w: "মানে...", s: 0.8, waste: true },
  { w: "মাসের শেষে", s: 0.9 }, { w: "আহ...", s: 1, waste: true }, { w: "টাকা থাকে না কেন?", s: 1.6 }, { w: "(চুপ)", s: 1.2, waste: true },
  { w: "আমরা আগে খরচ করি,", s: 1.6 }, { w: "পরে জমাই।", s: 1.1 }, { w: "উম...", s: 0.8, waste: true }, { w: "আজ থেকে", s: 0.8 }, { w: "মানে...", s: 0.7, waste: true }, { w: "উল্টোটা করুন।", s: 1.4 },
];
