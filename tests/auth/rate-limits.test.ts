import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import * as password from "@/lib/password";
import { AuthError } from "@/server/auth/errors";
import {
  login,
  PER_IP,
  registerUser,
  requestPasswordReset,
  resetAuthRateLimits,
  resetPassword,
  type AuthDeps,
} from "@/server/auth/service";
import { makeUser, resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";

let mailer: InMemoryMailer;
let deps: AuthDeps;
const ip = "10.0.0.1";

async function expectRateLimited(p: Promise<unknown>) {
  await expect(p).rejects.toMatchObject({ name: "AuthError", code: "RATE_LIMITED" });
  await p.catch((e) => expect(e).toBeInstanceOf(AuthError));
}

beforeEach(async () => {
  await resetDb();
  resetAuthRateLimits();
  mailer = new InMemoryMailer();
  deps = { mailer, now: () => new Date("2026-12-15T10:00:00Z") };
});

describe("registration per-IP limit", () => {
  it("refuses one registration too many from one IP without creating a user or sending mail", async () => {
    for (let i = 0; i < PER_IP.registrations; i++) {
      await registerUser({ name: "A", email: `u${i}@example.com`, password: "password123", ip }, deps);
    }
    expect(mailer.sent).toHaveLength(PER_IP.registrations);
    await expectRateLimited(registerUser({ name: "A", email: "late@example.com", password: "password123", ip }, deps));
    expect(await db.user.count()).toBe(PER_IP.registrations);
    expect(mailer.sent).toHaveLength(PER_IP.registrations);
    // Another IP has its own budget.
    await registerUser({ name: "A", email: "other@example.com", password: "password123", ip: "10.0.0.2" }, deps);
  });

  it("reserves the slot before any await (concurrent burst)", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: PER_IP.registrations + 5 }, (_, i) =>
        registerUser({ name: "A", email: `c${i}@example.com`, password: "password123", ip }, deps),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(PER_IP.registrations);
    expect(await db.user.count()).toBe(PER_IP.registrations);
  });

  it("a form with a mistake in it does not use up the budget", async () => {
    for (let i = 0; i <= PER_IP.registrations; i++) {
      await expect(registerUser({ name: "A", email: `u${i}@example.com`, password: "short", ip }, deps)).rejects.toMatchObject({ code: "WEAK_PASSWORD" });
    }
    await registerUser({ name: "A", email: "right@example.com", password: "password123", ip }, deps);
  });

  it("resetAuthRateLimits clears it", async () => {
    for (let i = 0; i < PER_IP.registrations; i++) {
      await registerUser({ name: "A", email: `u${i}@example.com`, password: "password123", ip }, deps);
    }
    resetAuthRateLimits();
    await registerUser({ name: "A", email: "again@example.com", password: "password123", ip }, deps);
  });
});

describe("password-reset (token consume) per-IP limit", () => {
  it("refuses the 11th attempt from one IP and does not consume the token", async () => {
    const user = await makeUser({ email: "alice@example.com" });
    for (let i = 0; i < 10; i++) {
      await expect(resetPassword("garbage", "new-password-1", deps, ip)).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    }
    await requestPasswordReset("alice@example.com", deps);
    const raw = /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0].text)![1];
    await expectRateLimited(resetPassword(raw, "new-password-1", deps, ip));
    expect((await db.emailToken.findFirstOrThrow({ where: { userId: user.id } })).usedAt).toBeNull();
    // Another IP can still use the token.
    await expect(resetPassword(raw, "new-password-1", deps, "10.0.0.2")).resolves.toBeUndefined();
  });
});

describe("forgot-password per-IP limit", () => {
  it("stops sending mail after 10 requests/hour from one IP, across different emails", async () => {
    for (let i = 0; i < 12; i++) await makeUser({ email: `v${i}@example.com` });
    for (let i = 0; i < 12; i++) {
      await expect(requestPasswordReset(`v${i}@example.com`, deps, ip)).resolves.toBeUndefined();
    }
    expect(mailer.sent).toHaveLength(10);
    await requestPasswordReset("v11@example.com", deps, "10.0.0.2");
    expect(mailer.sent).toHaveLength(11);
  });

  it("an IP-blocked request does not burn the victim's per-email budget", async () => {
    await makeUser({ email: "victim@example.com" });
    for (let i = 0; i < 10; i++) await requestPasswordReset(`ghost${i}@example.com`, deps, ip);
    await requestPasswordReset("victim@example.com", deps, ip);
    expect(mailer.sent).toHaveLength(0);
    for (let i = 0; i < 3; i++) await requestPasswordReset("victim@example.com", deps, "10.0.0.9");
    expect(mailer.sent).toHaveLength(3);
  });
});

describe("login all-emails per-IP limit", () => {
  it("refuses after too many attempts from one IP even when rotating emails", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    for (let i = 0; i < PER_IP.logins; i++) {
      await expect(login({ email: `rot${i}@example.com`, password: "wrong-wrong", ip }, deps)).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
      });
    }
    await expectRateLimited(login({ email: "rot-new@example.com", password: "wrong-wrong", ip }, deps));
    await expectRateLimited(login({ email: "alice@example.com", password: "password123", ip }, deps));
    // Another IP is unaffected.
    await expect(login({ email: "alice@example.com", password: "password123", ip: "10.0.0.2" }, deps)).resolves.toBeDefined();
  });
});

describe("resetPassword token pre-check", () => {
  it("does not hash the new password for an invalid, used or expired token", async () => {
    const spy = vi.spyOn(password, "hashPassword");
    await expect(resetPassword("garbage", "new-password-1", deps, ip)).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    expect(spy).not.toHaveBeenCalled();

    await makeUser({ email: "alice@example.com" });
    spy.mockClear();
    await requestPasswordReset("alice@example.com", deps);
    const raw = /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0].text)![1];
    const later = { ...deps, now: () => new Date("2026-12-15T12:00:00Z") };
    await expect(resetPassword(raw, "new-password-1", later, ip)).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    expect(spy).not.toHaveBeenCalled();

    await resetPassword(raw, "new-password-1", deps, ip);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockClear();
    await expect(resetPassword(raw, "new-password-2", deps, ip)).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("deletes the user's other unused RESET tokens when a reset succeeds", async () => {
    const user = await makeUser({ email: "alice@example.com" });
    await requestPasswordReset("alice@example.com", deps);
    const raw = /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0].text)![1];
    // A sibling token that is still unused (e.g. from a concurrent request).
    await db.emailToken.create({
      data: { userId: user.id, type: "RESET", tokenHash: "hash-newer", expiresAt: new Date("2026-12-15T11:00:00Z") },
    });
    await resetPassword(raw, "new-password-1", deps, ip);
    const rows = await db.emailToken.findMany({ where: { userId: user.id, type: "RESET", usedAt: null } });
    expect(rows).toHaveLength(0);
  });
});

describe("expired-verification recovery", () => {
  it("a reset verifies an unverified account, which can then log in", async () => {
    await makeUser({ email: "bob@example.com", verified: false, password: "old-password-1" });
    await requestPasswordReset("bob@example.com", deps);
    const raw = /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0].text)![1];
    await resetPassword(raw, "new-password-1", deps, ip);
    const row = await db.user.findUniqueOrThrow({ where: { email: "bob@example.com" } });
    expect(row.emailVerifiedAt).toEqual(deps.now());
    await expect(login({ email: "bob@example.com", password: "new-password-1", ip }, deps)).resolves.toBeDefined();
  });

  it("leaves an already-verified user's emailVerifiedAt unchanged", async () => {
    const user = await makeUser({ email: "carol@example.com" });
    const before = user.emailVerifiedAt;
    await requestPasswordReset("carol@example.com", deps);
    const raw = /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0].text)![1];
    await resetPassword(raw, "new-password-1", deps, ip);
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).toEqual(before);
  });
});

describe("registration rollback", () => {
  it("never deletes a user who got verified in the meantime", async () => {
    const failing = {
      async send() {
        await db.user.updateMany({ data: { emailVerifiedAt: new Date() } });
        throw new Error("smtp down");
      },
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(
      registerUser({ name: "A", email: "late@example.com", password: "password123", ip }, { ...deps, mailer: failing }),
    ).rejects.toThrow("smtp down");
    expect(await db.user.count({ where: { email: "late@example.com" } })).toBe(1);
    vi.restoreAllMocks();
  });
});
