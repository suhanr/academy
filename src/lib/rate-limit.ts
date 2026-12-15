/**
 * In-memory sliding-window rate limiter.
 *
 * State lives in this process only. The app is deployed on a single Azure App
 * Service instance, so that is sufficient; if it is ever scaled out to several
 * instances, replace this with a shared store (e.g. Redis or a DB table).
 *
 * - hit(key):  records an attempt (if allowed) and reports the outcome.
 * - peek(key): reports whether an attempt would be allowed, without recording one.
 * - reset(key): forgets all attempts for the key.
 * - size():    number of keys currently held (diagnostics and tests only).
 * A rejected hit is not recorded, so being blocked never extends the block.
 *
 * Eviction: keys are attacker-controlled (email, IP), so a key that is never
 * seen again must not live forever. Every SWEEP_EVERY_CALLS calls to hit/peek
 * the whole map is swept and any key whose newest attempt has left the window
 * is dropped. No timers are used. Memory is therefore bounded by the keys active
 * within one window plus at most SWEEP_EVERY_CALLS stale ones.
 */

/** How many hit/peek calls pass between full sweeps of the map. */
export const SWEEP_EVERY_CALLS = 1000;

export type RateLimitResult = { allowed: boolean; retryAfterMs: number };

export interface RateLimiter {
  hit(key: string): RateLimitResult;
  peek(key: string): RateLimitResult;
  reset(key: string): void;
  /** Number of keys currently stored. For diagnostics and tests. */
  size(): number;
}

export function createRateLimiter(opts: {
  max: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const { max, windowMs } = opts;
  const now = opts.now ?? Date.now;
  const attempts = new Map<string, number[]>();
  let callsSinceSweep = 0;

  function maybeSweep(t: number): void {
    if (++callsSinceSweep < SWEEP_EVERY_CALLS) return;
    callsSinceSweep = 0;
    for (const [key, stamps] of attempts) {
      // Timestamps are appended in order, so the last one is the newest.
      if (stamps[stamps.length - 1] <= t - windowMs) attempts.delete(key);
    }
  }

  // Drops expired timestamps and returns the live ones (oldest first).
  function live(key: string, t: number): number[] {
    const kept = (attempts.get(key) ?? []).filter((ts) => ts > t - windowMs);
    if (kept.length === 0) attempts.delete(key);
    else attempts.set(key, kept);
    return kept;
  }

  function evaluate(kept: number[], t: number): RateLimitResult {
    if (kept.length < max) return { allowed: true, retryAfterMs: 0 };
    return { allowed: false, retryAfterMs: Math.max(1, kept[kept.length - max] + windowMs - t) };
  }

  return {
    hit(key) {
      const t = now();
      maybeSweep(t);
      const kept = live(key, t);
      const result = evaluate(kept, t);
      if (result.allowed) attempts.set(key, [...kept, t]);
      return result;
    },
    peek(key) {
      const t = now();
      maybeSweep(t);
      return evaluate(live(key, t), t);
    },
    reset(key) {
      attempts.delete(key);
    },
    size() {
      return attempts.size;
    },
  };
}
