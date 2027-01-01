/** "2026-03-02T19:30" typed by the trainer is Bangladesh time (UTC+6, no daylight saving). */
export function parseDhakaLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+06:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The other way round: what a datetime-local field shows for this moment. */
export const toDhakaLocal = (date: Date): string => new Date(date.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(0, 16);
