import { describe, expect, it } from "vitest";
import { createRateLimiter, SWEEP_EVERY_CALLS } from "@/lib/rate-limit";

function setup(max = 2, windowMs = 1000) {
  let t = 10_000;
  const limiter = createRateLimiter({ max, windowMs, now: () => t });
  return { limiter, advance: (ms: number) => (t += ms) };
}

describe("createRateLimiter", () => {
  it("blocks the hit after max within the window, with retryAfterMs > 0", () => {
    const { limiter } = setup();
    expect(limiter.hit("k").allowed).toBe(true);
    expect(limiter.hit("k").allowed).toBe(true);
    const third = limiter.hit("k");
    expect(third.allowed).toBe(false);
    expect(third.retryAfterMs).toBeGreaterThan(0);
  });

  it("allows again once the window has passed", () => {
    const { limiter, advance } = setup();
    limiter.hit("k");
    limiter.hit("k");
    expect(limiter.hit("k").allowed).toBe(false);
    advance(1001);
    expect(limiter.hit("k").allowed).toBe(true);
  });

  it("slides: only attempts older than the window expire", () => {
    const { limiter, advance } = setup(2, 1000);
    limiter.hit("k"); // t=0
    advance(600);
    limiter.hit("k"); // t=600
    advance(500); // t=1100: first expired, second still counts
    expect(limiter.hit("k").allowed).toBe(true);
    const blocked = limiter.hit("k");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(500); // oldest counted hit is t=600; it leaves the window at t=1600
  });

  it("keeps keys independent", () => {
    const { limiter } = setup(1);
    expect(limiter.hit("a").allowed).toBe(true);
    expect(limiter.hit("a").allowed).toBe(false);
    expect(limiter.hit("b").allowed).toBe(true);
  });

  it("peek reports the state without consuming quota", () => {
    const { limiter } = setup(1);
    for (let i = 0; i < 5; i++) expect(limiter.peek("k").allowed).toBe(true);
    expect(limiter.hit("k").allowed).toBe(true);
    const peeked = limiter.peek("k");
    expect(peeked.allowed).toBe(false);
    expect(peeked.retryAfterMs).toBeGreaterThan(0);
    // peeking while blocked still does not extend the block
    expect(limiter.peek("k").retryAfterMs).toBe(peeked.retryAfterMs);
  });

  it("a blocked hit does not extend the block", () => {
    const { limiter, advance } = setup(1, 1000);
    limiter.hit("k");
    advance(900);
    expect(limiter.hit("k").allowed).toBe(false);
    advance(101);
    expect(limiter.hit("k").allowed).toBe(true);
  });

  it("reset clears one key only", () => {
    const { limiter } = setup(1);
    limiter.hit("a");
    limiter.hit("b");
    expect(limiter.peek("a").allowed).toBe(false);
    limiter.reset("a");
    expect(limiter.peek("a").allowed).toBe(true);
    expect(limiter.peek("b").allowed).toBe(false);
  });

  it("evicts keys whose attempts have all expired, even if never touched again", () => {
    const { limiter, advance } = setup(2, 1000);
    for (let i = 0; i < SWEEP_EVERY_CALLS; i++) limiter.hit(`spray-${i}`);
    expect(limiter.size()).toBe(SWEEP_EVERY_CALLS);
    advance(1001);
    // Unrelated traffic eventually triggers the opportunistic sweep.
    for (let i = 0; i < SWEEP_EVERY_CALLS; i++) limiter.peek("other");
    expect(limiter.size()).toBe(0);
  });

  it("keeps unexpired keys through a sweep and they still count toward the limit", () => {
    const { limiter, advance } = setup(2, 1000);
    for (let i = 0; i < SWEEP_EVERY_CALLS; i++) limiter.hit(`spray-${i}`);
    advance(600);
    limiter.hit("live"); // fresh, inside window when the sweep runs
    advance(500); // spray keys are 1100ms old (expired); "live" is 500ms old
    for (let i = 0; i < SWEEP_EVERY_CALLS; i++) limiter.peek("other");
    expect(limiter.size()).toBe(1);
    expect(limiter.hit("live").allowed).toBe(true); // 2nd of 2
    const blocked = limiter.hit("live");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(500);
  });
});
