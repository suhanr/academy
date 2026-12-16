import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sha256 } from "@/lib/tokens";
import { AuthError } from "@/server/auth/errors";
import { normalizeEmail, registerUser, verifyEmail, type AuthDeps } from "@/server/auth/service";
import { DisabledMailer, type Mailer } from "@/server/mail/mailer";
import { resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";

let mailer: InMemoryMailer;
let clock: Date;
let deps: AuthDeps;

const valid = { name: "Alice", email: "alice@example.com", password: "password123" };

function tokenFromMail(mail: { text: string }): string {
  const m = mail.text.match(/\/verify-email\?token=([A-Za-z0-9_-]+)/);
  if (!m) throw new Error("no verify link in mail");
  return m[1];
}

async function expectAuthError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ name: "AuthError", code });
  await p.catch((e) => expect(e).toBeInstanceOf(AuthError));
}

beforeEach(async () => {
  await resetDb();
  mailer = new InMemoryMailer();
  clock = new Date("2026-12-15T10:00:00Z");
  deps = { mailer, now: () => clock };
});

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Alice@Example.COM ")).toBe("alice@example.com");
  });
});

describe("registerUser", () => {
  it("normalizes the email and rejects the same address in another form", async () => {
    await registerUser({ ...valid, email: " Alice@Example.COM " }, deps);
    const user = await db.user.findFirstOrThrow();
    expect(user.email).toBe("alice@example.com");
    await expectAuthError(registerUser({ ...valid, email: "alice@example.com" }, deps), "EMAIL_TAKEN");
    expect(await db.user.count()).toBe(1);
  });

  it("returns the new user id and leaves the account unverified", async () => {
    const { userId } = await registerUser(valid, deps);
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.role).toBe("STUDENT");
    expect(user.passwordHash).not.toContain("password123");
  });

  it("rejects invalid input", async () => {
    await expectAuthError(registerUser({ ...valid, name: "" }, deps), "INVALID_INPUT");
    await expectAuthError(registerUser({ ...valid, name: "   " }, deps), "INVALID_INPUT");
    await expectAuthError(registerUser({ ...valid, name: "x".repeat(101) }, deps), "INVALID_INPUT");
    await expectAuthError(registerUser({ ...valid, email: "not-an-email" }, deps), "INVALID_INPUT");
    expect(await db.user.count()).toBe(0);
    expect(mailer.sent).toHaveLength(0);
  });

  describe("password rules (min 8 chars, max 72 UTF-8 bytes)", () => {
    it("rejects 7 characters", async () => {
      await expectAuthError(registerUser({ ...valid, password: "abcdefg" }, deps), "WEAK_PASSWORD");
    });
    it("accepts 8 characters", async () => {
      await expect(registerUser({ ...valid, password: "abcdefgh" }, deps)).resolves.toHaveProperty("userId");
    });
    it("rejects a 73-byte ASCII password", async () => {
      await expectAuthError(registerUser({ ...valid, password: "a".repeat(73) }, deps), "WEAK_PASSWORD");
    });
    it("accepts a 72-byte password", async () => {
      await expect(registerUser({ ...valid, password: "a".repeat(72) }, deps)).resolves.toHaveProperty("userId");
    });
    it("rejects a 25-character Bangla password (75 bytes)", async () => {
      const bangla = "ক".repeat(25);
      expect(Buffer.byteLength(bangla, "utf8")).toBe(75);
      await expectAuthError(registerUser({ ...valid, password: bangla }, deps), "WEAK_PASSWORD");
    });
    it("accepts a 24-character Bangla password (72 bytes)", async () => {
      await expect(registerUser({ ...valid, password: "ক".repeat(24) }, deps)).resolves.toHaveProperty("userId");
    });
  });

  it("sends exactly one email with a verify link and stores only the token hash", async () => {
    const { userId } = await registerUser(valid, deps);
    expect(mailer.sent).toHaveLength(1);
    const mail = mailer.sent[0];
    expect(mail.to).toBe("alice@example.com");
    expect(mail.text).toContain(`${env.APP_URL}/verify-email?token=`);
    const raw = tokenFromMail(mail);

    const tokens = await db.emailToken.findMany();
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ userId, type: "VERIFY", usedAt: null });
    expect(tokens[0].tokenHash).toBe(sha256(raw));
    expect(tokens[0].expiresAt.getTime()).toBe(clock.getTime() + 24 * 60 * 60 * 1000);
    // The raw token is not stored in any column of any row.
    expect(JSON.stringify(tokens)).not.toContain(raw);
    expect(JSON.stringify(await db.user.findMany())).not.toContain(raw);
  });

  it("yields one user and one EMAIL_TAKEN for simultaneous registrations", async () => {
    const results = await Promise.allSettled([
      registerUser(valid, deps),
      registerUser({ ...valid, email: "ALICE@example.com " }, deps),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const bad = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(bad).toHaveLength(1);
    expect(bad[0].reason).toBeInstanceOf(AuthError);
    expect(bad[0].reason.code).toBe("EMAIL_TAKEN");
    expect(await db.user.count()).toBe(1);
    expect(await db.emailToken.count()).toBe(1);
    expect(mailer.sent).toHaveLength(1);
  });
});

describe("registerUser when the verification mail fails", () => {
  const boom = new Error("smtp down");
  const failing: Mailer = {
    send: async () => {
      throw boom;
    },
  };

  it("rejects with the mailer error, leaves no user or token, and allows a retry", async () => {
    await expect(registerUser(valid, { mailer: failing, now: () => clock })).rejects.toBe(boom);
    expect(await db.user.count({ where: { email: valid.email } })).toBe(0);
    expect(await db.emailToken.count()).toBe(0);

    await expect(registerUser(valid, deps)).resolves.toHaveProperty("userId");
    expect(mailer.sent).toHaveLength(1);
    expect(await db.user.count()).toBe(1);
  });

  it("still rethrows the mailer error when the cleanup itself fails", async () => {
    const spy = vi.spyOn(db.user, "deleteMany").mockRejectedValueOnce(new Error("db gone\nargs: SECRET-HASH"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(registerUser(valid, { mailer: failing, now: () => clock })).rejects.toBe(boom);
      expect(logged).toHaveBeenCalled();
      const text = logged.mock.calls.flat().join(" ");
      expect(text).toContain("db gone");
      expect(text).not.toContain("SECRET-HASH");
    } finally {
      spy.mockRestore();
      logged.mockRestore();
    }
  });

  it("still reports EMAIL_TAKEN for an existing account", async () => {
    await registerUser(valid, deps);
    await expectAuthError(registerUser(valid, { mailer: failing, now: () => clock }), "EMAIL_TAKEN");
    expect(await db.user.count()).toBe(1);
  });
});

describe("registerUser when mail is disabled", () => {
  it("rolls back and reports MAIL_UNAVAILABLE without logging recipient details", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expectAuthError(
        registerUser(valid, { mailer: new DisabledMailer(), now: () => clock }),
        "MAIL_UNAVAILABLE",
      );
      expect(await db.user.count()).toBe(0);
      expect(await db.emailToken.count()).toBe(0);
      const logged = [...warn.mock.calls, ...err.mock.calls].flat().join(" ");
      expect(logged).not.toContain(valid.email);
    } finally {
      warn.mockRestore();
      err.mockRestore();
    }
  });
});

describe("verifyEmail", () => {
  async function register() {
    const { userId } = await registerUser(valid, deps);
    return { userId, token: tokenFromMail(mailer.sent[0]) };
  }

  it("sets emailVerifiedAt and marks the token used", async () => {
    const { userId, token } = await register();
    await verifyEmail(token, deps);
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.emailVerifiedAt).toEqual(clock);
    expect((await db.emailToken.findFirstOrThrow()).usedAt).toEqual(clock);
  });

  it("rejects reuse of the token", async () => {
    const { token } = await register();
    await verifyEmail(token, deps);
    await expectAuthError(verifyEmail(token, deps), "INVALID_TOKEN");
  });

  it("rejects an expired token and leaves the user unverified", async () => {
    const { userId, token } = await register();
    clock = new Date(clock.getTime() + 25 * 60 * 60 * 1000);
    await expectAuthError(verifyEmail(token, deps), "INVALID_TOKEN");
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).emailVerifiedAt).toBeNull();
  });

  it("rejects garbage and empty tokens", async () => {
    await register();
    await expectAuthError(verifyEmail("garbage", deps), "INVALID_TOKEN");
    await expectAuthError(verifyEmail("", deps), "INVALID_TOKEN");
  });

  it("does not accept a RESET token", async () => {
    const { userId } = await register();
    await db.emailToken.create({
      data: { userId, type: "RESET", tokenHash: sha256("reset-raw"), expiresAt: new Date(clock.getTime() + 1000) },
    });
    await expectAuthError(verifyEmail("reset-raw", deps), "INVALID_TOKEN");
  });

  it("succeeds once and fails once for simultaneous verifications", async () => {
    const { token } = await register();
    const results = await Promise.allSettled([verifyEmail(token, deps), verifyEmail(token, deps)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const bad = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(bad).toHaveLength(1);
    expect(bad[0].reason).toBeInstanceOf(AuthError);
    expect(bad[0].reason.code).toBe("INVALID_TOKEN");
  });
});
