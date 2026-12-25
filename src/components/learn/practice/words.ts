import type { MessageKey } from "@/lib/i18n/en";

const WORDS = [
  "check", "up", "down", "drag", "orderHelp", "movedTo", "sortHelp", "pool", "poolEmpty", "boxEmpty", "back", "placedIn", "takenOut", "left", "wrong",
  "right", "again", "write", "count", "enough", "checklist", "submit", "short", "untick", "yours", "sample", "written", "edit",
] as const;

/** Every text the three practices show, translated on the server. */
export type PracticeWords = Record<(typeof WORDS)[number], string>;

export function practiceWords(t: (key: MessageKey) => string): PracticeWords {
  return Object.fromEntries(WORDS.map((k) => [k, t(`classroom.practice.${k}`)])) as PracticeWords;
}
