// Spaced repetition for flashcards: a small SM-2 variant. A card starts "new" (due now); each
// review moves its next due date further out when it was easy and pulls it back when it was missed.

export const GRADES = { again: 0, hard: 1, good: 2, easy: 3 } as const;
export type Grade = (typeof GRADES)[keyof typeof GRADES];

export type CardState = { ease: number; intervalDays: number; reps: number };
export type NextCardState = CardState & { dueAt: Date };

export const NEW_CARD: CardState = { ease: 2.5, intervalDays: 0, reps: 0 };
const MIN_EASE = 1.3;
const MS_DAY = 24 * 60 * 60 * 1000;
/** A missed card comes back this soon. */
const AGAIN_DELAY_MS = 10 * 60 * 1000;

export function isGrade(value: unknown): value is Grade {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function nextState(prev: CardState, grade: Grade, now: Date): NextCardState {
  if (grade === GRADES.again) {
    return { ease: Math.max(MIN_EASE, round2(prev.ease - 0.2)), intervalDays: 0, reps: 0, dueAt: new Date(now.getTime() + AGAIN_DELAY_MS) };
  }
  let ease = prev.ease;
  let days: number;
  if (grade === GRADES.hard) {
    ease = Math.max(MIN_EASE, round2(ease - 0.15));
    days = Math.max(1, Math.round(prev.intervalDays * 1.2));
  } else if (grade === GRADES.good) {
    days = prev.intervalDays === 0 ? 1 : Math.max(prev.intervalDays + 1, Math.round(prev.intervalDays * ease));
  } else {
    ease = round2(ease + 0.15);
    days = prev.intervalDays === 0 ? 3 : Math.max(prev.intervalDays + 2, Math.round(prev.intervalDays * ease * 1.3));
  }
  return { ease, intervalDays: days, reps: prev.reps + 1, dueAt: new Date(now.getTime() + days * MS_DAY) };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
