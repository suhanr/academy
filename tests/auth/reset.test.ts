import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sha256 } from "@/lib/tokens";
import { AuthError } from "@/server/auth/errors";
import {
  login,
  requestPasswordReset,
  resetAuthRateLimits,
  resetPassword,
  verifyEmail,
  type AuthDeps,
} from "@/server/auth/service";
import { createSession, getSessionUser } from "@/server/auth/session";
import { isChallengeOpen, openChallenge } from "@/server/auth/two-step";
import { DisabledMailer, type Mailer } from "@/server/mail/mailer";
import { makeUser, resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";
import { signedIn } from "./helpers";

let mailer: InMemoryMailer;
let clock: Date;
let deps: AuthDeps;
const ip = "10.0.0.1";
const HOUR = 60 * 60 * 1000;

function tokenFromMail(mail: { text: string }): string {
  const m = mail.text.match(/\/reset-password\?token=([A-Za-z0-9_-]+)/);
  if (!m) throw new Error("no reset link in mail");
  return m[1];
}

async function expectAuthError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ name: "AuthError", code });
  await p.catch((e) => expect(e).toBeInstanceOf(AuthError));
}

beforeEach(async () => {
  await resetDb();
  resetAuthRateLimits();
  mailer = new InMemoryMailer();
  clock = new Date("2026-12-15T10:00:00Z");
  deps = { mailer, now: () => clock };
});

describe("requestPasswordReset", () => {
  it("resolves and sends no mail for an unknown email", async () => {
    await expect(requestPasswordReset("ghost@example.com", deps)).resolves.toBeUndefined();
    expect(mailer.sent).toHaveLength(0);
    expect(await db.emailToken.count()).toBe(0);
  });

  it("sends exactly one mail with a link, stores only the token hash, expires in 1 hour", async () => {
    const user = await makeUser({ email: "alice@example.com" });
    await expect(requestPasswordReset("  Alice@Example.COM ", deps)).resolves.toBeUndefined();
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe("alice@example.com");
    const raw = tokenFromMail(mailer.sent[0]);
    expect(mailer.sent[0].text).toContain(`${env.APP_URL}/reset-password?token=${raw}`);
    const row = await db.emailToken.findFirstOrThrow();
    expect(row.type).toBe("RESET");
    expect(row.userId).toBe(user.id);
    expect(row.tokenHash).toBe(sha256(raw));
    expect(row.tokenHash).not.toBe(raw);
    expect(row.expiresAt).toEqual(new Date(clock.getTime() + HOUR));
    expect(JSON.stringify(row)).not.toContain(raw);
  });

  it("treats unverified accounts like verified ones", async () => {
    await makeUser({ email: "bob@example.com", verified: false });
    await requestPasswordReset("bob@example.com", deps);
    expect(mailer.sent).toHaveLength(1);
  });

  it("stops sending after 3 requests per hour per email, still resolving", async () => {
    await makeUser({ email: "alice@example.com" });
    for (let i = 0; i < 5; i++) {
      await expect(requestPasswordReset("alice@example.com", deps)).resolves.toBeUndefined();
    }
    expect(mailer.sent).toHaveLength(3);
    expect(await db.emailToken.count()).toBe(1); // older links are retired
    // A differently-written form of the same address shares the budget.
    await requestPasswordReset(" ALICE@example.com", deps);
    expect(mailer.sent).toHaveLength(3);
    // Another email has its own budget.
    await makeUser({ email: "carol@example.com" });
    await requestPasswordReset("carol@example.com", deps);
    expect(mailer.sent).toHaveLength(4);
  });

  it("reserves the rate-limit slot before any await (concurrent burst)", async () => {
    await makeUser({ email: "alice@example.com" });
    await Promise.all(Array.from({ length: 10 }, () => requestPasswordReset("alice@example.com", deps)));
    expect(mailer.sent).toHaveLength(3);
  });

  it("resetAuthRateLimits clears the reset-request limiter too", async () => {
    await makeUser({ email: "alice@example.com" });
    for (let i = 0; i < 4; i++) await requestPasswordReset("alice@example.com", deps);
    expect(mailer.sent).toHaveLength(3);
    resetAuthRateLimits();
    await requestPasswordReset("alice@example.com", deps);
    expect(mailer.sent).toHaveLength(4);
  });

  it("only the newest link works once a newer one is requested", async () => {
    await makeUser({ email: "alice@example.com" });
    await requestPasswordReset("alice@example.com", deps);
    await requestPasswordReset("alice@example.com", deps);
    const [first, second] = mailer.sent.map(tokenFromMail);
    await expectAuthError(resetPassword(first, "new-password-1", deps), "INVALID_TOKEN");
    await expect(resetPassword(second, "new-password-1", deps)).resolves.toBeUndefined();
  });

  it("does not touch another user's reset tokens", async () => {
    await makeUser({ email: "alice@example.com" });
    await makeUser({ email: "carol@example.com" });
    await requestPasswordReset("alice@example.com", deps);
    await requestPasswordReset("carol@example.com", deps);
    const [aliceToken] = mailer.sent.map(tokenFromMail);
    await expect(resetPassword(aliceToken, "new-password-1", deps)).resolves.toBeUndefined();
  });

  it("says that mail is off, for a known and an unknown address alike, and leaves no token", async () => {
    await makeUser({ email: "alice@example.com" });
    const off = { ...deps, mailer: new DisabledMailer() };
    // Many times: an address that exists must not start answering differently once a limit is hit.
    for (let i = 0; i < 5; i++) {
      await expectAuthError(requestPasswordReset("alice@example.com", off, ip), "MAIL_UNAVAILABLE");
      await expectAuthError(requestPasswordReset("ghost@example.com", off, ip), "MAIL_UNAVAILABLE");
    }
    expect(await db.emailToken.count()).toBe(0);
  });

  describe("when the mailer fails", () => {
    let spy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      spy = vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("swallows the error, leaves no dangling token and logs no secrets", async () => {
      await makeUser({ email: "alice@example.com" });
      let leaked = "";
      const failing: Mailer = {
        async send(msg) {
          leaked = msg.text;
          throw new Error("smtp down");
        },
      };
      await expect(requestPasswordReset("alice@example.com", { ...deps, mailer: failing })).resolves.toBeUndefined();
      expect(await db.emailToken.count()).toBe(0);
      const raw = tokenFromMail({ text: leaked });
      const logged = JSON.stringify(spy.mock.calls);
      expect(logged).toContain("smtp down");
      expect(logged).not.toContain(raw);
      expect(logged).not.toContain("alice@example.com");
      spy.mockRestore();
    });

    it("keeps the previous link working when the new send fails", async () => {
      await makeUser({ email: "alice@example.com" });
      await requestPasswordReset("alice@example.com", deps);
      const first = tokenFromMail(mailer.sent[0]);
      const failing: Mailer = {
        async send() {
          throw new Error("smtp down");
        },
      };
      await requestPasswordReset("alice@example.com", { ...deps, mailer: failing });
      await expect(resetPassword(first, "new-password-1", deps)).resolves.toBeUndefined();
      spy.mockRestore();
    });
  });
});

describe("resetPassword", () => {
  async function requested(email = "alice@example.com", password = "old-password-1") {
    const user = await makeUser({ email, password });
    await requestPasswordReset(email, deps);
    return { user, token: tokenFromMail(mailer.sent[mailer.sent.length - 1]) };
  }

  it("changes the password: old fails login, new works", async () => {
    const { token } = await requested();
    await resetPassword(token, "new-password-1", deps);
    await expectAuthError(login({ email: "alice@example.com", password: "old-password-1", ip }, deps), "INVALID_CREDENTIALS");
    const res = signedIn(await login({ email: "alice@example.com", password: "new-password-1", ip }, deps));
    expect(res.user.email).toBe("alice@example.com");
  });

  it("logs out every existing session of that user only", async () => {
    const { user, token } = await requested();
    const other = await makeUser({ email: "carol@example.com" });
    const s1 = await createSession(user.id, { ip }, clock);
    const s2 = await createSession(user.id, { ip }, clock);
    const keep = await createSession(other.id, { ip }, clock);
    await resetPassword(token, "new-password-1", deps);
    expect(await getSessionUser(s1, clock)).toBeNull();
    expect(await getSessionUser(s2, clock)).toBeNull();
    expect(await getSessionUser(keep, clock)).not.toBeNull();
  });

  it("ends a login that waits for its two-step code", async () => {
    const { user, token } = await requested();
    const challenge = await openChallenge(user.id, clock);
    await resetPassword(token, "new-password-1", deps);
    expect(await isChallengeOpen(challenge, clock)).toBe(false);
  });

  it("marks the token used and rejects reuse", async () => {
    const { token } = await requested();
    await resetPassword(token, "new-password-1", deps);
    expect((await db.emailToken.findFirstOrThrow()).usedAt).toEqual(clock);
    await expectAuthError(resetPassword(token, "another-pass-2", deps), "INVALID_TOKEN");
    // Password stayed the first new one.
    await login({ email: "alice@example.com", password: "new-password-1", ip }, deps);
  });

  it("rejects a token older than 1 hour and leaves the password unchanged", async () => {
    const { token } = await requested();
    clock = new Date(clock.getTime() + HOUR + 1000);
    await expectAuthError(resetPassword(token, "new-password-1", deps), "INVALID_TOKEN");
    await login({ email: "alice@example.com", password: "old-password-1", ip }, deps);
  });

  it("rejects garbage, empty and non-string tokens", async () => {
    await requested();
    await expectAuthError(resetPassword("garbage", "new-password-1", deps), "INVALID_TOKEN");
    await expectAuthError(resetPassword("", "new-password-1", deps), "INVALID_TOKEN");
    await expectAuthError(resetPassword(undefined as never, "new-password-1", deps), "INVALID_TOKEN");
  });

  it("rejects a weak password with WEAK_PASSWORD and leaves the token usable", async () => {
    const { token } = await requested();
    await expectAuthError(resetPassword(token, "short", deps), "WEAK_PASSWORD");
    await expectAuthError(resetPassword(token, "ক".repeat(25), deps), "WEAK_PASSWORD"); // 75 bytes
    await expectAuthError(resetPassword(token, undefined as never, deps), "WEAK_PASSWORD");
    expect((await db.emailToken.findFirstOrThrow()).usedAt).toBeNull();
    await expect(resetPassword(token, "new-password-1", deps)).resolves.toBeUndefined();
  });

  it("does not accept a VERIFY token", async () => {
    const user = await makeUser({ email: "dave@example.com", password: "old-password-1" });
    await db.emailToken.create({
      data: { userId: user.id, type: "VERIFY", tokenHash: sha256("verify-raw"), expiresAt: new Date(clock.getTime() + HOUR) },
    });
    await expectAuthError(resetPassword("verify-raw", "new-password-1", deps), "INVALID_TOKEN");
    await login({ email: "dave@example.com", password: "old-password-1", ip }, deps);
  });

  it("is not accepted by verifyEmail (RESET token)", async () => {
    await makeUser({ email: "alice@example.com", verified: false });
    await requestPasswordReset("alice@example.com", deps);
    await expectAuthError(verifyEmail(tokenFromMail(mailer.sent[0]), deps), "INVALID_TOKEN");
  });

  it("succeeds once and fails once for simultaneous resets with the same token", async () => {
    const { token } = await requested();
    const results = await Promise.allSettled([
      resetPassword(token, "new-password-A", deps),
      resetPassword(token, "new-password-B", deps),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const bad = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(bad).toHaveLength(1);
    expect(bad[0].reason).toBeInstanceOf(AuthError);
    expect(bad[0].reason.code).toBe("INVALID_TOKEN");
  });
});
