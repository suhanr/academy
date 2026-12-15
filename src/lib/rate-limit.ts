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
 * A rejected hit is not recorded, so being blocked never extends the block.
 */
export type RateLimitResult = { allowed: boolean; retryAfterMs: number };

export interface RateLimiter {
  hit(key: string): RateLimitResult;
  peek(key: string): RateLimitResult;
  reset(key: string): void;
}

export function createRateLimiter(opts: {
  max: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const { max, windowMs } = opts;
  const now = opts.now ?? Date.now;
  const attempts = new Map<string, number[]>();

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
      const kept = live(key, t);
      const result = evaluate(kept, t);
      if (result.allowed) attempts.set(key, [...kept, t]);
      return result;
    },
    peek(key) {
      const t = now();
      return evaluate(live(key, t), t);
    },
    reset(key) {
      attempts.delete(key);
    },
  };
}
