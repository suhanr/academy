import type { MessageKey } from "@/lib/i18n/en";

const KEYS = [
  "play", "pause", "back", "forward", "seek", "speed", "mute", "unmute", "volume", "full", "fullExit", "loading", "slow", "offline",
  "elsewhere", "here", "tooFast", "login", "loginLink", "none", "preparing", "error", "retry", "mark",
] as const;

export type PlayerLabels = Record<(typeof KEYS)[number], string>;

/** Every text of the player, for the server page that renders it. */
export function playerLabels(t: (key: MessageKey) => string): PlayerLabels {
  return Object.fromEntries(KEYS.map((k) => [k, t(`player.${k}`)])) as PlayerLabels;
}
