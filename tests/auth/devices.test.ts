import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sha256 } from "@/lib/tokens";
import { MAX_KNOWN_DEVICES } from "@/server/auth/devices";
import { login, resetAuthRateLimits, type AuthDeps } from "@/server/auth/service";
import { DisabledMailer, type Mailer } from "@/server/mail/mailer";
import { makeUser, resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";
import { signedIn } from "./helpers";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36";
let mailer: InMemoryMailer;
let clock: Date;
let deps: AuthDeps;

const enter = async (email: string, deviceToken?: string, over: Partial<AuthDeps> = {}) =>
  signedIn(await login({ email, password: "password123", ip: "203.0.113.9", userAgent: CHROME, deviceToken }, { ...deps, ...over }));
const kinds = async () => (await db.securityEvent.findMany({ select: { kind: true } })).map((e) => e.kind);

beforeEach(async () => {
  await resetDb();
  resetAuthRateLimits();
  mailer = new InMemoryMailer();
  clock = new Date("2026-12-25T10:05:00Z");
  deps = { mailer, now: () => clock };
});

describe("new device notice", () => {
  it("only remembers the first browser ever, and stays quiet when it comes back", async () => {
    const user = await makeUser({ email: "s@example.com" });
    const first = await enter("s@example.com");
    expect(first.deviceToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await db.knownDevice.findFirstOrThrow()).toMatchObject({ userId: user.id, tokenHash: sha256(first.deviceToken), label: "Chrome · Windows" });
    clock = new Date(clock.getTime() + 60_000);
    const again = await enter("s@example.com", first.deviceToken);
    expect(again.deviceToken).toBe(first.deviceToken);
    expect(await db.knownDevice.findMany({ select: { lastSeenAt: true } })).toEqual([{ lastSeenAt: clock }]);
    expect(await kinds()).toEqual([]);
    expect(mailer.sent).toHaveLength(0);
  });

  it("writes an event and a bilingual mail for an unknown browser", async () => {
    const user = await makeUser({ email: "s@example.com" });
    await enter("s@example.com");
    await enter("s@example.com");
    expect(await db.securityEvent.findMany()).toMatchObject([{ kind: "NEW_DEVICE", userId: user.id, ip: "203.0.113.9", meta: { device: "Chrome · Windows" } }]);
    expect(mailer.sent).toHaveLength(1);
    const { to, text } = mailer.sent[0];
    expect(to).toBe("s@example.com");
    expect(text).toContain("Chrome · Windows");
    expect(text).toContain("203.0.113.9");
    // 10:05 UTC is 16:05 in Bangladesh.
    expect(text).toContain("4:05");
    expect(text).toContain("৪:০৫");
    expect(text).toContain(`${env.APP_URL}/forgot-password`);
  });

  it("calls it an admin login for admins", async () => {
    await makeUser({ email: "a@example.com", role: "ADMIN" });
    await enter("a@example.com");
    await enter("a@example.com");
    expect(await kinds()).toEqual(["ADMIN_LOGIN"]);
  });

  it("knows a browser per account: two people on one browser keep one token", async () => {
    await makeUser({ email: "s@example.com" });
    await makeUser({ email: "t@example.com" });
    const s = await enter("s@example.com");
    const t = await enter("t@example.com", s.deviceToken);
    expect(t.deviceToken).toBe(s.deviceToken);
    expect(await db.knownDevice.count()).toBe(2);
    // For the second person this browser was the first one ever, so nobody is alarmed.
    expect(await kinds()).toEqual([]);
  });

  it("replaces a cookie that is not one of ours", async () => {
    await makeUser({ email: "s@example.com" });
    expect((await enter("s@example.com", "x".repeat(500))).deviceToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await enter("s@example.com", "")).deviceToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("neither a broken nor a hanging nor a disabled mailer holds up the login", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await makeUser({ email: "s@example.com" });
    await enter("s@example.com");
    const broken: Mailer = { send: async () => { throw new Error("smtp down"); } };
    const hanging: Mailer = { send: () => new Promise(() => {}) };
    for (const m of [broken, hanging, new DisabledMailer()]) expect((await enter("s@example.com", undefined, { mailer: m })).sessionToken).toBeTruthy();
    expect(await kinds()).toEqual(["NEW_DEVICE", "NEW_DEVICE", "NEW_DEVICE"]);
    expect(err.mock.calls.flat().join(" ")).toContain("smtp down");
    err.mockRestore();
  });

  it("keeps the ten browsers used last", async () => {
    await makeUser({ email: "s@example.com" });
    const tokens: string[] = [];
    for (let i = 0; i < MAX_KNOWN_DEVICES + 2; i++) {
      clock = new Date(clock.getTime() + 60_000);
      tokens.push((await enter("s@example.com")).deviceToken);
      // The first browser is used all the time, so it is never the one to go.
      if (i > 0) await enter("s@example.com", tokens[0]);
    }
    const kept = new Set((await db.knownDevice.findMany({ select: { tokenHash: true } })).map((d) => d.tokenHash));
    expect(kept.size).toBe(MAX_KNOWN_DEVICES);
    expect(kept.has(sha256(tokens[0]))).toBe(true);
    expect(kept.has(sha256(tokens[1]))).toBe(false);
  });

  it("two first sign-ins at the same moment: one is the first, the other is reported", async () => {
    await makeUser({ email: "s@example.com" });
    await Promise.all([enter("s@example.com"), enter("s@example.com")]);
    expect(await db.knownDevice.count()).toBe(2);
    expect(await kinds()).toEqual(["NEW_DEVICE"]);
  });
});
