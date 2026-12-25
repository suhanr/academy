import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlaybackSession } from "@/components/learn/player/session";

type Reply = [status: number, body: object] | "offline";
const GRANT = { token: "m_one", videoId: "v1", durationSec: 60, ttlSec: 300, beatSec: 20 };
const calls: string[] = [];
let replies: Reply[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  calls.length = 0;
  vi.stubGlobal("fetch", async (_url: string, init: { method: string; body: string }) => {
    const { takeOver } = JSON.parse(init.body) as { takeOver?: boolean };
    calls.push(init.method === "PUT" ? "renew" : takeOver ? "take" : "ask");
    const reply = replies.shift();
    if (!reply || reply === "offline") throw new TypeError("fetch failed");
    return Response.json(reply[1], { status: reply[0] });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function started(more: Reply[] = []) {
  const stop = vi.fn();
  const fresh = vi.fn();
  replies = [[200, GRANT], ...more];
  const session = new PlaybackSession("l1", false, stop, fresh);
  expect(await session.start()).toBe(true);
  return { session, stop, fresh };
}
const minutes = (n: number) => vi.setSystemTime(Date.now() + n * 60_000);

describe("PlaybackSession", () => {
  it("asks once and renews only every 20 seconds while playing", async () => {
    const { session } = await started([[200, { ttlSec: 300 }]]);
    session.beat();
    expect(await session.use()).toBe("m_one");
    expect(calls).toEqual(["take"]);
    vi.setSystemTime(Date.now() + 21_000);
    session.beat();
    session.beat();
    await vi.advanceTimersByTimeAsync(10);
    expect(calls).toEqual(["take", "renew"]);
  });

  it("gets a new grant by itself after a long sleep, without pushing anybody away", async () => {
    const { session, stop, fresh } = await started([[410, { error: "expired" }], [200, { ...GRANT, token: "m_two" }]]);
    minutes(600);
    expect(await session.use()).toBe("m_two");
    expect(calls).toEqual(["take", "renew", "ask"]);
    expect(fresh).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
  });

  it("stops when another player took over", async () => {
    const { session, stop } = await started([[409, { error: "elsewhere" }]]);
    session.refused(403, null);
    await expect(session.use()).rejects.toThrow();
    expect(stop).toHaveBeenCalledExactlyOnceWith("elsewhere", undefined);
    session.beat();
    expect(calls).toEqual(["take", "renew"]);
  });

  it("waits as long as the server says after a 429", async () => {
    const { session } = await started();
    session.refused(429, 3);
    let got = "";
    void session.use().then((t) => (got = t));
    await vi.advanceTimersByTimeAsync(2900);
    expect(got).toBe("");
    await vi.advanceTimersByTimeAsync(200);
    expect(got).toBe("m_one");
    expect(calls).toEqual(["take"]);
  });

  it("keeps trying while the network or the server is away", async () => {
    const { session, stop } = await started(["offline", "offline", [502, {}], [200, { ttlSec: 300 }]]);
    minutes(6);
    const token = session.use();
    await vi.advanceTimersByTimeAsync(6100);
    expect(await token).toBe("m_one");
    expect(stop).not.toHaveBeenCalled();
  });

  it("tells a cut-off player how long to wait, and stops when the video was replaced", async () => {
    const first = await started([[429, { error: "tooFast", retryAfterSec: 900 }]]);
    first.session.refused(403, null);
    await expect(first.session.use()).rejects.toThrow();
    expect(first.stop).toHaveBeenCalledExactlyOnceWith("tooFast", 900);

    const second = await started([[410, { error: "expired" }], [200, { ...GRANT, videoId: "v2" }]]);
    second.session.refused(403, null);
    await expect(second.session.use()).rejects.toThrow();
    expect(second.stop).toHaveBeenCalledExactlyOnceWith("error", undefined);
  });
});
