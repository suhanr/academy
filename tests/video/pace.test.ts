import { describe, expect, it } from "vitest";
import { createPacer, PERSON_PACE } from "@/server/video/pace";
import { SEGMENT_SEC } from "@/server/video/transcode";

function setup() {
  let ms = 1_000_000;
  const pacer = createPacer({ ...PERSON_PACE, now: () => ms });
  return {
    pacer,
    wait: (sec: number) => (ms += sec * 1000),
    time: () => ms / 1000,
  };
}

/** A player as ours behaves: it asks for one segment at a time and waits as long as it is told. */
function viewer(s: ReturnType<typeof setup>, key = "u:1") {
  const count = { denied: 0, cutOff: 0, waited: 0 };
  const load = (index: number) => {
    for (;;) {
      const v = s.pacer.take(key, `v/${index}`, SEGMENT_SEC);
      if (v.ok) return;
      count.denied += 1;
      if (v.tooFast) count.cutOff += 1;
      count.waited += v.retryAfterSec;
      s.wait(v.retryAfterSec);
    }
  };
  return { count, load };
}

describe("pacing: honest use", () => {
  it("lets an hour play at 2x without a single refusal", () => {
    const s = setup();
    const { count, load } = viewer(s);
    for (let i = 0; i < 5; i++) load(i); // start-up buffer, all at once
    for (let i = 5; i < 600; i++) {
      s.wait(SEGMENT_SEC / 2);
      load(i);
    }
    expect(count).toEqual({ denied: 0, cutOff: 0, waited: 0 });
  });

  it("never cuts off somebody who jumps around wildly for minutes, and keeps their waits short", () => {
    const s = setup();
    const { count, load } = viewer(s);
    const started = s.time();
    let jumps = 0;
    while (s.time() - started < 180) {
      const at = (jumps * 37) % 580;
      load(at);
      load(at + 1);
      s.wait(1); // a new place every second, always one never seen before
      jumps += 1;
    }
    expect(count.cutOff).toBe(0);
    expect(count.waited / count.denied).toBeLessThanOrEqual(3);
  });

  it("makes going back and forth between places, a reload and a return visit almost free", () => {
    const s = setup();
    const { count, load } = viewer(s);
    for (let round = 0; round < 12; round++) {
      for (const start of [0, 40]) for (let i = 0; i < 5; i++) load(start + i);
      s.wait(1);
    }
    expect(count.denied).toBe(0);
  });
});

describe("pacing: downloads", () => {
  it("cuts off a loop that ignores the refusals, once, after about one start-up buffer", () => {
    const s = setup();
    let got = 0;
    let cutOff = 0;
    for (let i = 0; i < 40; i++) {
      s.wait(0.02);
      const v = s.pacer.take("u:1", `v/${i}`, SEGMENT_SEC);
      if (v.ok) got += 1;
      else if (v.tooFast) cutOff += 1;
    }
    expect(got * SEGMENT_SEC).toBeLessThanOrEqual(PERSON_PACE.burst + 6);
    expect(cutOff).toBe(1);
  });

  it("gives a patient downloader no more than a fast viewer gets", () => {
    const s = setup();
    const { load } = viewer(s);
    const started = s.time();
    for (let i = 0; i < 100; i++) load(i); // ten minutes of video
    expect(s.time() - started).toBeGreaterThan(150);
  });

  it("counts every account on its own", () => {
    const s = setup();
    for (let i = 0; i < 100; i++) s.pacer.take("u:1", `v/${i}`, SEGMENT_SEC);
    expect(s.pacer.take("u:1", "v/200", SEGMENT_SEC).ok).toBe(false);
    expect(s.pacer.take("u:2", "v/200", SEGMENT_SEC).ok).toBe(true);
  });

  it("forgets accounts that went quiet", () => {
    const s = setup();
    for (let i = 0; i < 50; i++) s.pacer.take(`u:${i}`, "v/0", SEGMENT_SEC);
    s.wait(3600);
    for (let i = 0; i < 1000; i++) s.pacer.take("u:new", "v/0", 0);
    expect(s.pacer.size()).toBe(1);
  });
});
