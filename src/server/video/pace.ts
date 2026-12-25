/**
 * Keeps the stream at the speed a person can watch: a token bucket in seconds of video. It lives in
 * this process only, which is enough for the single app container (see src/lib/rate-limit.ts).
 *
 * Asking for the same segment again (jumping back, a reload, a second look) costs almost nothing:
 * whoever has it gains nothing, and a viewer who moves around must not run dry.
 *
 * Every refusal is a strike. Our player waits as long as it is told, so its strikes fade faster than
 * they come; a downloader that keeps asking collects them within a second and is cut off.
 */
export type Verdict = { ok: true } | { ok: false; retryAfterSec: number; tooFast: boolean };

export type Pace = {
  /** Seconds of video earned per second. */
  rate: number;
  /** Seconds of video that may be fetched at once: the start-up buffer and a few jumps. */
  burst: number;
  /** Refusals in a row before `tooFast`. */
  strikes: number;
};

/** One person: up to 2x speed, with room to jump around. */
export const PERSON_PACE: Pace = { rate: 2.5, burst: 90, strikes: 12 };
/** One address without an account: a phone network can put a whole neighbourhood behind it. */
export const CROWD_PACE: Pace = { rate: 100, burst: 3600, strikes: Infinity };

const REPEAT_COST = 0.5;
const STRIKES_FORGOTTEN_PER_SEC = 0.5;
const IDLE_MS = 30 * 60_000;
const SWEEP_EVERY_CALLS = 1000;

type Bucket = { credit: number; strikes: number; at: number; seen: Set<string> };

export type Pacer = {
  take(key: string, item: string, sec: number): Verdict;
  /** Number of buckets held (tests only). */
  size(): number;
};

export function createPacer({ rate, burst, strikes: maxStrikes, now = Date.now }: Pace & { now?: () => number }): Pacer {
  const buckets = new Map<string, Bucket>();
  let calls = 0;

  function bucket(key: string, t: number): Bucket {
    const b = buckets.get(key) ?? { credit: burst, strikes: 0, at: t, seen: new Set<string>() };
    const passed = Math.max(0, t - b.at) / 1000;
    b.credit = Math.min(burst, b.credit + passed * rate);
    b.strikes = Math.max(0, b.strikes - passed * STRIKES_FORGOTTEN_PER_SEC);
    b.at = t;
    buckets.set(key, b);
    return b;
  }

  return {
    take(key, item, sec) {
      const t = now();
      if (++calls % SWEEP_EVERY_CALLS === 0) {
        for (const [k, b] of buckets) if (t - b.at > IDLE_MS) buckets.delete(k);
      }
      const b = bucket(key, t);
      const cost = b.seen.has(item) ? Math.min(REPEAT_COST, sec) : sec;
      if (b.credit >= cost) {
        b.credit -= cost;
        b.seen.add(item);
        return { ok: true };
      }
      b.strikes += 1;
      const tooFast = b.strikes > maxStrikes;
      if (tooFast) b.strikes = 0;
      return { ok: false, tooFast, retryAfterSec: Math.max(1, Math.ceil((cost - b.credit) / rate)) };
    },
    size: () => buckets.size,
  };
}
