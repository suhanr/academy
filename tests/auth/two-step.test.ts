import type { User } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/tokens";
import { finishLogin, login, resetAuthRateLimits, type AuthDeps } from "@/server/auth/service";
import { createSession, getSessionUser } from "@/server/auth/session";
import { totpCode, totpStep } from "@/server/auth/totp";
import {
  cancelPairing,
  CHALLENGE_ATTEMPTS,
  confirmPairing,
  getTwoStep,
  isChallengeOpen,
  readCode,
  renewRecoveryCodes,
  startPairing,
  turnOffTwoStep,
} from "@/server/auth/two-step";
import { makeUser, resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";

const PASSWORD = "password123";
const ip = "10.0.0.1";
let clock: Date;
let deps: AuthDeps;
let admin: User;

const later = (sec: number) => (clock = new Date(clock.getTime() + sec * 1000));
const code = (secret: string, offset = 0) => totpCode(secret, totpStep(clock) + offset);
const wrong = (secret: string) => String((Number(code(secret)) + 1) % 1_000_000).padStart(6, "0");
const events = async () => (await db.securityEvent.findMany({ orderBy: { createdAt: "asc" }, select: { kind: true } })).map((e) => e.kind);
const expectCode = (p: Promise<unknown>, expected: string) => expect(p).rejects.toMatchObject({ name: "AuthError", code: expected });

async function turnOn(): Promise<{ secret: string; codes: string[] }> {
  await startPairing(admin.id);
  const state = await getTwoStep(admin.id);
  if (state.state !== "pairing") throw new Error("not pairing");
  const codes = await confirmPairing(admin.id, code(state.secret), { ip }, clock);
  later(60); // the pairing used up this moment's code
  return { secret: state.secret, codes };
}

async function passwordStep(): Promise<string> {
  const res = await login({ email: admin.email, password: PASSWORD, ip }, deps);
  if (!("challengeToken" in res)) throw new Error("expected a second step");
  return res.challengeToken;
}

beforeEach(async () => {
  await resetDb();
  resetAuthRateLimits();
  clock = new Date("2026-12-25T10:00:00Z");
  deps = { mailer: new InMemoryMailer(), now: () => clock };
  admin = await makeUser({ email: "boss@example.com", role: "ADMIN", password: PASSWORD });
});

describe("readCode", () => {
  it("forgives spaces, hyphens, case, Bangla digits and look-alikes", () => {
    expect(readCode(" 123 456 ")).toEqual({ kind: "totp", code: "123456" });
    expect(readCode("১২৩৪৫৬")).toEqual({ kind: "totp", code: "123456" });
    expect(readCode("abcde-fghij")).toEqual({ kind: "recovery", code: "ABCDEFGHIJ" });
    expect(readCode("ab0de 1gh8j")).toEqual({ kind: "recovery", code: "ABODEIGHBJ" });
    for (const bad of ["", "12345", "1234567", "abcde", "abcde-fghi!", "abcdefghijk"]) expect(readCode(bad)).toBeNull();
  });
});

describe("pairing", () => {
  it("counts only after a right code, and shows the recovery codes once", async () => {
    expect(await getTwoStep(admin.id)).toEqual({ state: "off" });
    await startPairing(admin.id);
    const pairing = await getTwoStep(admin.id);
    if (pairing.state !== "pairing") throw new Error("not pairing");
    expect(pairing.uri).toContain(pairing.secret);
    // Still no second step, and a second tab shows the same secret.
    expect(await login({ email: admin.email, password: PASSWORD, ip }, deps)).toHaveProperty("sessionToken");
    await startPairing(admin.id);
    expect(await getTwoStep(admin.id)).toEqual(pairing);

    await expectCode(confirmPairing(admin.id, wrong(pairing.secret), { ip }, clock), "WRONG_CODE");
    await expectCode(confirmPairing(admin.id, "", { ip }, clock), "WRONG_CODE");
    const codes = await confirmPairing(admin.id, code(pairing.secret), { ip }, clock);
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const c of codes) expect(c).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
    const row = await db.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(row.recoveryCodes).toEqual(codes.map((c) => sha256(c.replace("-", ""))));
    expect(await getTwoStep(admin.id)).toEqual({ state: "on", since: clock, codesLeft: 8 });
    expect(await events()).toEqual(["TWO_STEP_ON"]);
    expect(await db.auditLog.findMany({ select: { action: true, actorId: true } })).toEqual([{ action: "twoStep.on", actorId: admin.id }]);
  });

  it("signs out the other browsers, whose sessions needed only the password", async () => {
    const mine = await createSession(admin.id, {}, clock);
    const other = await createSession(admin.id, {}, clock);
    await startPairing(admin.id);
    const state = await getTwoStep(admin.id);
    if (state.state !== "pairing") throw new Error("not pairing");
    await confirmPairing(admin.id, code(state.secret), { ip, sessionToken: mine }, clock);
    expect(await getSessionUser(mine, clock)).not.toBeNull();
    expect(await getSessionUser(other, clock)).toBeNull();
  });

  it("can be given up, and neither starting nor giving up touches a finished one", async () => {
    await startPairing(admin.id);
    await cancelPairing(admin.id);
    expect(await getTwoStep(admin.id)).toEqual({ state: "off" });
    const { secret } = await turnOn();
    await startPairing(admin.id);
    await cancelPairing(admin.id);
    expect((await getTwoStep(admin.id)).state).toBe("on");
    await expectCode(confirmPairing(admin.id, code(secret), { ip }, clock), "WRONG_CODE");
    expect((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).totpSecret).toBe(secret);
  });

  it("is confirmed once when two tabs send the code together", async () => {
    await startPairing(admin.id);
    const state = await getTwoStep(admin.id);
    if (state.state !== "pairing") throw new Error("not pairing");
    const results = await Promise.allSettled([1, 2].map(() => confirmPairing(admin.id, code(state.secret), { ip }, clock)));
    const won = results.filter((r) => r.status === "fulfilled");
    expect(won).toHaveLength(1);
    const row = await db.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(row.recoveryCodes).toEqual((won[0] as PromiseFulfilledResult<string[]>).value.map((c) => sha256(c.replace("-", ""))));
  });
});

describe("login with two-step on", () => {
  it("gives no session for the password alone, and one after the code", async () => {
    const { secret } = await turnOn();
    const challenge = await passwordStep();
    expect(await db.session.count()).toBe(0);
    expect(await db.knownDevice.count()).toBe(0);
    expect((await db.loginChallenge.findFirstOrThrow()).tokenHash).toBe(sha256(challenge));
    expect(await isChallengeOpen(challenge, clock)).toBe(true);

    const done = await finishLogin(challenge, code(secret), { ip, userAgent: "UA" }, deps);
    expect(done.user).toEqual({ id: admin.id, name: admin.name, email: admin.email, role: "ADMIN" });
    expect(await getSessionUser(done.sessionToken, clock)).toEqual(done.user);
    expect(await db.loginChallenge.count()).toBe(0);
    await expectCode(finishLogin(challenge, code(secret, 1), { ip }, deps), "CHALLENGE_EXPIRED");
  });

  it("gives the same answer to a wrong password as without two-step", async () => {
    await turnOn();
    await expectCode(login({ email: admin.email, password: "wrong-wrong", ip }, deps), "INVALID_CREDENTIALS");
    expect(await db.loginChallenge.count()).toBe(0);
  });

  it("accepts a phone that is one step slow or fast", async () => {
    const { secret } = await turnOn();
    await finishLogin(await passwordStep(), code(secret, -1), { ip }, deps);
    await finishLogin(await passwordStep(), code(secret, 1), { ip }, deps);
    // The fast phone's next code comes one step later and still works.
    await expectCode(finishLogin(await passwordStep(), code(secret), { ip }, deps), "WRONG_CODE");
    later(30);
    await finishLogin(await passwordStep(), code(secret, 1), { ip }, deps);
  });

  it("never takes the same code twice, not even in another login or at the same moment", async () => {
    const { secret } = await turnOn();
    const [a, b, c] = [await passwordStep(), await passwordStep(), await passwordStep()];
    const results = await Promise.allSettled([a, b].map((t) => finishLogin(t, code(secret), { ip }, deps)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expectCode(finishLogin(c, code(secret), { ip }, deps), "WRONG_CODE");
    expect(await db.session.count()).toBe(1);
  });

  it("makes one session when one login is submitted twice", async () => {
    const { secret, codes } = await turnOn();
    const challenge = await passwordStep();
    const results = await Promise.allSettled([finishLogin(challenge, code(secret), { ip }, deps), finishLogin(challenge, codes[0], { ip }, deps)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.session.count()).toBe(1);
  });

  it("closes after five wrong codes and tells the owner once", async () => {
    const { secret } = await turnOn();
    const challenge = await passwordStep();
    for (let i = 1; i < CHALLENGE_ATTEMPTS; i++) await expectCode(finishLogin(challenge, wrong(secret), { ip }, deps), "WRONG_CODE");
    expect(await events()).toEqual(["TWO_STEP_ON"]);
    await expectCode(finishLogin(challenge, wrong(secret), { ip }, deps), "CHALLENGE_EXPIRED");
    await expectCode(finishLogin(challenge, code(secret), { ip }, deps), "CHALLENGE_EXPIRED");
    expect(await events()).toEqual(["TWO_STEP_ON", "TWO_STEP_FAILED"]);
    expect(await db.session.count()).toBe(0);
  });

  it("does not let guesses sent together share an attempt", async () => {
    const { secret } = await turnOn();
    const challenge = await passwordStep();
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => finishLogin(challenge, wrong(secret), { ip }, deps)));
    const codes = results.map((r) => (r.status === "rejected" ? r.reason.code : "OK"));
    expect(codes.filter((c) => c === "WRONG_CODE")).toHaveLength(CHALLENGE_ATTEMPTS - 1);
    expect((await events()).filter((k) => k === "TWO_STEP_FAILED")).toHaveLength(1);
  });

  it("a typing slip that can be no code at all costs no attempt", async () => {
    const { secret } = await turnOn();
    const challenge = await passwordStep();
    for (let i = 0; i < 10; i++) await expectCode(finishLogin(challenge, "12345", { ip }, deps), "WRONG_CODE");
    await finishLogin(challenge, code(secret), { ip }, deps);
  });

  it("limits guesses per account over many logins, and reports the one who never finishes a login", async () => {
    const { secret } = await turnOn();
    const outcomes: string[] = [];
    for (let i = 0; i < 7; i++) {
      const challenge = await passwordStep();
      for (let j = 0; j < 4; j++) outcomes.push(await finishLogin(challenge, wrong(secret), { ip }, deps).then(() => "OK", (e) => e.code));
    }
    expect(outcomes.filter((o) => o === "WRONG_CODE")).toHaveLength(20);
    expect(outcomes.filter((o) => o === "RATE_LIMITED")).toHaveLength(8);
    expect((await events()).filter((k) => k === "TWO_STEP_FAILED")).toHaveLength(1);
  });

  it("ends after ten minutes", async () => {
    const { secret } = await turnOn();
    const challenge = await passwordStep();
    later(10 * 60 + 1);
    expect(await isChallengeOpen(challenge, clock)).toBe(false);
    await expectCode(finishLogin(challenge, code(secret), { ip }, deps), "CHALLENGE_EXPIRED");
    await passwordStep(); // clears the dead one away
    expect(await db.loginChallenge.count()).toBe(1);
  });

  it("refuses made-up tokens", async () => {
    await turnOn();
    for (const bad of ["", "nope", undefined as never]) await expectCode(finishLogin(bad, "123456", { ip }, deps), "CHALLENGE_EXPIRED");
    expect(await isChallengeOpen(undefined, clock)).toBe(false);
  });
});

describe("recovery codes", () => {
  it("each works once, and the owner is told", async () => {
    const { codes } = await turnOn();
    await finishLogin(await passwordStep(), codes[2].toLowerCase(), { ip }, deps);
    await expectCode(finishLogin(await passwordStep(), codes[2], { ip }, deps), "WRONG_CODE");
    expect(await getTwoStep(admin.id)).toMatchObject({ codesLeft: 7 });
    const event = await db.securityEvent.findFirstOrThrow({ where: { kind: "RECOVERY_CODE_USED" } });
    expect(event).toMatchObject({ userId: admin.id, ip, meta: { left: 7 } });
  });

  it("two used at the same moment both disappear", async () => {
    const { codes } = await turnOn();
    const [a, b] = [await passwordStep(), await passwordStep()];
    await Promise.all([finishLogin(a, codes[0], { ip }, deps), finishLogin(b, codes[1], { ip }, deps)]);
    expect(await getTwoStep(admin.id)).toMatchObject({ codesLeft: 6 });
  });

  it("the same one used twice at the same moment passes once", async () => {
    const { codes } = await turnOn();
    const [a, b] = [await passwordStep(), await passwordStep()];
    const results = await Promise.allSettled([a, b].map((t) => finishLogin(t, codes[0], { ip }, deps)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("turning it off and new recovery codes", () => {
  it("need the password and a fresh code", async () => {
    const { secret, codes } = await turnOn();
    await expectCode(turnOffTwoStep(admin.id, "wrong-wrong", code(secret), ip, clock), "WRONG_PASSWORD");
    await expectCode(turnOffTwoStep(admin.id, PASSWORD, wrong(secret), ip, clock), "WRONG_CODE");
    expect((await getTwoStep(admin.id)).state).toBe("on");
    // A wrong password did not use the code up.
    const renewed = await renewRecoveryCodes(admin.id, PASSWORD, code(secret), clock);
    expect(renewed).toHaveLength(8);
    await expectCode(finishLogin(await passwordStep(), codes[0], { ip }, deps), "WRONG_CODE");
    // The code that made the new list cannot also turn it all off.
    await expectCode(turnOffTwoStep(admin.id, PASSWORD, code(secret), ip, clock), "WRONG_CODE");
    await turnOffTwoStep(admin.id, PASSWORD, renewed[0], ip, clock);
    expect(await getTwoStep(admin.id)).toEqual({ state: "off" });
    expect(await db.loginChallenge.count()).toBe(0);
    expect(await login({ email: admin.email, password: PASSWORD, ip }, deps)).toHaveProperty("sessionToken");
    expect((await events()).slice(0, 2)).toEqual(["TWO_STEP_ON", "TWO_STEP_OFF"]);
    expect((await db.auditLog.findMany({ orderBy: { createdAt: "asc" } })).map((a) => a.action)).toEqual(["twoStep.on", "twoStep.codes", "twoStep.off"]);
  });

  it("stop after ten wrong passwords", async () => {
    const { secret } = await turnOn();
    for (let i = 0; i < 10; i++) await expectCode(turnOffTwoStep(admin.id, "wrong-wrong", code(secret), ip, clock), "WRONG_PASSWORD");
    await expectCode(turnOffTwoStep(admin.id, PASSWORD, code(secret), ip, clock), "RATE_LIMITED");
  });
});
