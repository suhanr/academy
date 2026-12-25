// Where the lesson video is right now, shared between the player and the "ask a question" tab.
// Browser only; a page has at most one lesson player.
let seconds: number | null = null;

export function setPlayerTime(sec: number | null): void {
  seconds = sec;
}

/** Whole seconds into the video, or null when the page has no video (or it never started). */
export function getPlayerTime(): number | null {
  return seconds === null ? null : Math.floor(seconds);
}
