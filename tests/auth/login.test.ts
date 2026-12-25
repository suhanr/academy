import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AuthError } from "@/server/auth/errors";
import { login, resetAuthRateLimits, type AuthDeps } from "@/server/auth/service";
import { getSessionUser } from "@/server/auth/session";
import { makeUser, resetDb } from "../helpers/db";
import { DisabledMailer } from "@/server/mail/mailer";
import { InMemoryMailer } from "../helpers/mailer";
import { signedIn } from "./helpers";

let deps: AuthDeps;
const ip = "10.0.0.1";

async function expectAuthError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ name: "AuthError", code });
  await p.catch((e) => expect(e).toBeInstanceOf(AuthError));
}

beforeEach(async () => {
  await resetDb();
  resetAuthRateLimits();
  deps = { mailer: new InMemoryMailer(), now: () => new Date() };
});

describe("login", () => {
  it("normalizes the email and returns a working session", async () => {
    const user = await makeUser({ email: "alice@example.com", name: "Alice", password: "password123" });
    const res = signedIn(await login({ email: "  ALICE@example.com", password: "password123", ip, userAgent: "UA" }, deps));
    expect(res.user).toEqual({ id: user.id, name: "Alice", email: "alice@example.com", role: "STUDENT" });
    expect(await getSessionUser(res.sessionToken)).toEqual(res.user);
    const row = await db.session.findFirstOrThrow();
    expect(row.ip).toBe(ip);
    expect(row.userAgent).toBe("UA");
  });

  it("rejects a wrong password and an unknown email with the same error", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    const wrong = login({ email: "alice@example.com", password: "nope-nope-nope", ip }, deps);
    await expectAuthError(wrong, "INVALID_CREDENTIALS");
    const unknown = login({ email: "ghost@example.com", password: "password123", ip }, deps);
    await expectAuthError(unknown, "INVALID_CREDENTIALS");
    const a = (await wrong.catch((e: unknown) => e)) as Error;
    const b = (await unknown.catch((e: unknown) => e)) as Error;
    expect(a.message).toBe(b.message);
    expect(await db.session.count()).toBe(0);
  });

  it("rejects malformed input as invalid credentials", async () => {
    await expectAuthError(login({ email: undefined as never, password: "x", ip }, deps), "INVALID_CREDENTIALS");
    await expectAuthError(login({ email: "a@example.com", password: undefined as never, ip }, deps), "INVALID_CREDENTIALS");
  });

  it("refuses unverified accounts only after the right password, without a session", async () => {
    await makeUser({ email: "bob@example.com", password: "password123", verified: false });
    await expectAuthError(login({ email: "bob@example.com", password: "wrong-wrong", ip }, deps), "INVALID_CREDENTIALS");
    await expectAuthError(login({ email: "bob@example.com", password: "password123", ip }, deps), "EMAIL_NOT_VERIFIED");
    expect(await db.session.count()).toBe(0);
  });

  it("lets unverified accounts in while mail is off, because nobody can verify then", async () => {
    const user = await makeUser({ email: "bob@example.com", password: "password123", verified: false });
    const off = { ...deps, mailer: new DisabledMailer() };
    await expectAuthError(login({ email: "bob@example.com", password: "wrong-wrong", ip }, off), "INVALID_CREDENTIALS");
    const res = signedIn(await login({ email: "bob@example.com", password: "password123", ip }, off));
    expect((await getSessionUser(res.sessionToken))?.id).toBe(user.id);
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).toBeNull();
  });

  it("does not count an unverified-but-correct login as a failed attempt", async () => {
    await makeUser({ email: "bob@example.com", password: "password123", verified: false });
    for (let i = 0; i < 8; i++) {
      await expectAuthError(login({ email: "bob@example.com", password: "password123", ip }, deps), "EMAIL_NOT_VERIFIED");
    }
  });

  it("rate limits the sixth failed attempt, even with the right password", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    for (let i = 0; i < 5; i++) {
      await expectAuthError(login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps), "INVALID_CREDENTIALS");
    }
    await expectAuthError(login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps), "RATE_LIMITED");
    await expectAuthError(login({ email: "alice@example.com", password: "password123", ip }, deps), "RATE_LIMITED");
    expect(await db.session.count()).toBe(0);
  });

  it("keys the limit on email+ip and normalizes the email in the key", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    for (let i = 0; i < 5; i++) {
      await expectAuthError(login({ email: " Alice@Example.com", password: "wrong-wrong", ip }, deps), "INVALID_CREDENTIALS");
    }
    await expectAuthError(login({ email: "alice@example.com", password: "password123", ip }, deps), "RATE_LIMITED");
    const ok = signedIn(await login({ email: "alice@example.com", password: "password123", ip: "10.0.0.2" }, deps));
    expect(ok.user.email).toBe("alice@example.com");
  });

  it("counts unknown emails toward the limit", async () => {
    for (let i = 0; i < 5; i++) {
      await expectAuthError(login({ email: "ghost@example.com", password: "whatever-123", ip }, deps), "INVALID_CREDENTIALS");
    }
    await expectAuthError(login({ email: "ghost@example.com", password: "whatever-123", ip }, deps), "RATE_LIMITED");
  });

  it("clears the failure count after a successful login", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    for (let i = 0; i < 4; i++) {
      await expectAuthError(login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps), "INVALID_CREDENTIALS");
    }
    await login({ email: "alice@example.com", password: "password123", ip }, deps);
    for (let i = 0; i < 4; i++) {
      await expectAuthError(login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps), "INVALID_CREDENTIALS");
    }
  });

  it("allows at most 5 password checks for 10 concurrent wrong-password logins", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps)),
    );
    const codes = results.map((r) => (r.status === "rejected" ? (r.reason as AuthError).code : "OK"));
    expect(codes.filter((c) => c === "INVALID_CREDENTIALS")).toHaveLength(5);
    expect(codes.filter((c) => c === "RATE_LIMITED")).toHaveLength(5);
  });

  it("does not let concurrent guesses race past the limit to a correct password", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    const wrong = Array.from({ length: 5 }, () => login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps));
    const right = login({ email: "alice@example.com", password: "password123", ip }, deps);
    // `right` rejects before it is awaited below; observe it now to avoid an unhandled rejection.
    const rightOutcome = Promise.allSettled([right]);
    await Promise.allSettled(wrong);
    await rightOutcome;
    await expectAuthError(right, "RATE_LIMITED");
    expect(await db.session.count()).toBe(0);
  });

  it("clears the counter on a successful login even when the slot was reserved first", async () => {
    await makeUser({ email: "alice@example.com", password: "password123" });
    for (let i = 0; i < 4; i++) {
      await expectAuthError(login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps), "INVALID_CREDENTIALS");
    }
    await login({ email: "alice@example.com", password: "password123", ip }, deps);
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => login({ email: "alice@example.com", password: "wrong-wrong", ip }, deps)),
    );
    expect(results.every((r) => r.status === "rejected" && (r.reason as AuthError).code === "INVALID_CREDENTIALS")).toBe(true);
  });
});
