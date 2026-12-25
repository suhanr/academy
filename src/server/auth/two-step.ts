import { randomBytes } from "node:crypto";
import { Prisma, type User } from "@prisma/client";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { createRateLimiter } from "@/lib/rate-limit";
import { randomToken, sha256 } from "@/lib/tokens";
import { recordAudit } from "@/server/audit";
import { recordSecurityEvent } from "@/server/security/events";
import { AuthError } from "./errors";
import type { SessionUser } from "./session";
import { base32Encode, matchTotp, newTotpSecret, otpauthUri } from "./totp";

export const CHALLENGE_TTL_SEC = 10 * 60;
export const CHALLENGE_ATTEMPTS = 5;
export const RECOVERY_CODES = 8;
const RECOVERY_LENGTH = 10;

// In-memory like every limiter here (see src/lib/rate-limit.ts), one account per key.
function newLimiters() {
  return {
    // Wrong codes per account per hour, over all its logins: someone who knows the password could
    // otherwise open one login after another and keep guessing.
    codes: createRateLimiter({ max: 20, windowMs: 60 * 60 * 1000 }),
    // Password and code checks on /admin/security.
    manage: createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 }),
  };
}
let limiters = newLimiters();
/** Intended for tests. */
export function resetTwoStepRateLimits(): void {
  limiters = newLimiters();
}

// ---- codes ----

/**
 * What a person typed as either kind of code, or null when it can be neither. Spaces and hyphens
 * do not matter, Bangla digits count, and 0, 1 and 8 in a recovery code (which it never contains)
 * are read as the letters they look like.
 */
export function readCode(raw: string): { kind: "totp" | "recovery"; code: string } | null {
  const text = raw.replace(/[\s-]/g, "").replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).toUpperCase();
  if (/^\d{6}$/.test(text)) return { kind: "totp", code: text };
  const code = text.replace(/0/g, "O").replace(/1/g, "I").replace(/8/g, "B");
  return new RegExp(`^[A-Z2-7]{${RECOVERY_LENGTH}}$`).test(code) ? { kind: "recovery", code } : null;
}

function newRecoveryCodes(): { shown: string[]; hashes: string[] } {
  const codes = Array.from({ length: RECOVERY_CODES }, () => base32Encode(randomBytes(7)).slice(0, RECOVERY_LENGTH));
  return { shown: codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`), hashes: codes.map(sha256) };
}

/** Uses up a code of this account. One statement each, so the same code can never pass twice. */
async function takeCode(userId: string, raw: string, now: Date): Promise<{ kind: "totp" } | { kind: "recovery"; left: number } | null> {
  const read = readCode(raw);
  if (!read) return null;
  if (read.kind === "totp") {
    const user = await db.user.findUnique({ where: { id: userId }, select: { totpSecret: true, totpEnabledAt: true } });
    if (!user?.totpSecret || !user.totpEnabledAt) return null;
    const step = matchTotp(user.totpSecret, read.code, now);
    if (step === null) return null;
    const { count } = await db.user.updateMany({
      where: { id: userId, totpSecret: user.totpSecret, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return count === 1 ? { kind: "totp" } : null;
  }
  const hash = sha256(read.code);
  const rows = await db.$queryRaw<{ left: number }[]>(Prisma.sql`
    UPDATE "User" SET "recoveryCodes" = array_remove("recoveryCodes", ${hash})
    WHERE "id" = ${userId} AND "totpEnabledAt" IS NOT NULL AND ${hash} = ANY("recoveryCodes")
    RETURNING cardinality("recoveryCodes") AS "left"`);
  return rows.length === 1 ? { kind: "recovery", left: rows[0].left } : null;
}

// ---- the second step of a login ----

/** The password was right: opens the second step and returns the token for its cookie. */
export async function openChallenge(userId: string, now: Date): Promise<string> {
  const token = randomToken();
  await db.loginChallenge.deleteMany({ where: { userId, expiresAt: { lte: now } } });
  await db.loginChallenge.create({
    data: { userId, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + CHALLENGE_TTL_SEC * 1000) },
  });
  return token;
}

/** Whether the login behind this cookie still waits for its code. */
export async function isChallengeOpen(token: string | undefined, now: Date = new Date()): Promise<boolean> {
  if (!token) return false;
  const count = await db.loginChallenge.count({
    where: { tokenHash: sha256(token), expiresAt: { gt: now }, attempts: { lt: CHALLENGE_ATTEMPTS } },
  });
  return count > 0;
}

export async function dropChallenge(token: string): Promise<void> {
  await db.loginChallenge.deleteMany({ where: { tokenHash: sha256(token) } });
}

/** Checks the code of an open login and closes it. Returns the account that may be signed in now. */
export async function passChallenge(token: string, code: string, ip: string, now: Date): Promise<SessionUser> {
  if (typeof token !== "string" || token.length === 0) throw new AuthError("CHALLENGE_EXPIRED");
  const tokenHash = sha256(token);
  if (typeof code !== "string" || !readCode(code)) {
    // A slip of the finger, not a guess: costs no attempt.
    throw new AuthError((await isChallengeOpen(token, now)) ? "WRONG_CODE" : "CHALLENGE_EXPIRED");
  }
  // Take the attempt before looking at the code, so guesses sent at the same time cannot share one.
  const [challenge] = await db.loginChallenge.updateManyAndReturn({
    where: { tokenHash, expiresAt: { gt: now }, attempts: { lt: CHALLENGE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
    select: { id: true, userId: true, attempts: true },
  });
  if (!challenge) throw new AuthError("CHALLENGE_EXPIRED");
  if (!limiters.codes.hit(challenge.userId).allowed) throw new AuthError("RATE_LIMITED");

  const used = await takeCode(challenge.userId, code, now);
  if (!used) {
    const closed = challenge.attempts >= CHALLENGE_ATTEMPTS;
    if (closed) await db.loginChallenge.deleteMany({ where: { id: challenge.id } });
    // The last guess of the hour counts too, for someone who never uses up one login's attempts.
    if (closed || !limiters.codes.peek(challenge.userId).allowed) await recordSecurityEvent({ kind: "TWO_STEP_FAILED", userId: challenge.userId, ip });
    throw new AuthError(closed ? "CHALLENGE_EXPIRED" : "WRONG_CODE");
  }
  // Two right codes sent at the same time (app and recovery) still make one sign-in.
  const { count } = await db.loginChallenge.deleteMany({ where: { id: challenge.id } });
  if (count !== 1) throw new AuthError("CHALLENGE_EXPIRED");
  limiters.codes.reset(challenge.userId);
  if (used.kind === "recovery") await recordSecurityEvent({ kind: "RECOVERY_CODE_USED", userId: challenge.userId, ip, meta: { left: used.left } });
  return db.user.findUniqueOrThrow({ where: { id: challenge.userId }, select: { id: true, name: true, email: true, role: true } });
}

// ---- turning it on and off (/admin/security) ----

export type TwoStepState =
  | { state: "off" }
  | { state: "pairing"; secret: string; uri: string }
  | { state: "on"; since: Date; codesLeft: number };

export async function getTwoStep(userId: string): Promise<TwoStepState> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true, totpSecret: true, totpEnabledAt: true, recoveryCodes: true },
  });
  if (user.totpEnabledAt) return { state: "on", since: user.totpEnabledAt, codesLeft: user.recoveryCodes.length };
  if (!user.totpSecret) return { state: "off" };
  return { state: "pairing", secret: user.totpSecret, uri: otpauthUri(user.totpSecret, user.email) };
}

/** Prepares a secret. An unfinished pairing keeps its secret, so a second tab shows the same code. */
export async function startPairing(userId: string): Promise<void> {
  await db.user.updateMany({ where: { id: userId, totpEnabledAt: null, totpSecret: null }, data: { totpSecret: newTotpSecret() } });
}

export async function cancelPairing(userId: string): Promise<void> {
  await db.user.updateMany({ where: { id: userId, totpEnabledAt: null }, data: { totpSecret: null } });
}

/**
 * Turns two-step login on once the app shows the right code, and returns the recovery codes: the
 * only time they exist in readable form. Every other browser is signed out, because its session was
 * opened with the password alone.
 */
export async function confirmPairing(userId: string, code: string, meta: { ip: string; sessionToken?: string }, now: Date = new Date()): Promise<string[]> {
  if (!limiters.manage.hit(userId).allowed) throw new AuthError("RATE_LIMITED");
  const user = await db.user.findUnique({ where: { id: userId }, select: { totpSecret: true, totpEnabledAt: true } });
  const read = readCode(code);
  const step = user?.totpSecret && !user.totpEnabledAt && read?.kind === "totp" ? matchTotp(user.totpSecret, read.code, now) : null;
  if (!user?.totpSecret || step === null) throw new AuthError("WRONG_CODE");
  const { shown, hashes } = newRecoveryCodes();
  await db.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: userId, totpSecret: user.totpSecret, totpEnabledAt: null },
      data: { totpEnabledAt: now, totpLastStep: step, recoveryCodes: hashes },
    });
    if (count !== 1) throw new AuthError("WRONG_CODE");
    await tx.session.deleteMany({ where: { userId, ...(meta.sessionToken ? { tokenHash: { not: sha256(meta.sessionToken) } } : {}) } });
    await recordAudit({ actorId: userId, action: "twoStep.on", entityType: "User", entityId: userId }, tx);
  });
  limiters.manage.reset(userId);
  await recordSecurityEvent({ kind: "TWO_STEP_ON", userId, ip: meta.ip });
  return shown;
}

/** The account's own password, checked again before something that weakens or hands out access. */
export async function assertOwnPassword(userId: string, password: string): Promise<void> {
  if (!limiters.manage.hit(userId).allowed) throw new AuthError("RATE_LIMITED");
  const user = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user || typeof password !== "string" || !(await verifyPassword(password, user.passwordHash))) throw new AuthError("WRONG_PASSWORD");
  limiters.manage.reset(userId);
}

async function assertPasswordAndCode(userId: string, password: string, code: string, now: Date): Promise<void> {
  if (!limiters.codes.peek(userId).allowed) throw new AuthError("RATE_LIMITED");
  await assertOwnPassword(userId, password);
  if (!limiters.codes.hit(userId).allowed) throw new AuthError("RATE_LIMITED");
  if (typeof code !== "string" || !(await takeCode(userId, code, now))) throw new AuthError("WRONG_CODE");
  limiters.codes.reset(userId);
}

/** Every trace of two-step login on an account; shared with create-admin, the way back in. */
export async function clearTwoStep(tx: Prisma.TransactionClient, userId: string): Promise<User> {
  await tx.loginChallenge.deleteMany({ where: { userId } });
  return tx.user.update({ where: { id: userId }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: [] } });
}

export async function turnOffTwoStep(userId: string, password: string, code: string, ip: string, now: Date = new Date()): Promise<void> {
  await assertPasswordAndCode(userId, password, code, now);
  await db.$transaction(async (tx) => {
    await clearTwoStep(tx, userId);
    await recordAudit({ actorId: userId, action: "twoStep.off", entityType: "User", entityId: userId }, tx);
  });
  await recordSecurityEvent({ kind: "TWO_STEP_OFF", userId, ip });
}

/** Replaces the recovery codes; the old ones stop working. */
export async function renewRecoveryCodes(userId: string, password: string, code: string, now: Date = new Date()): Promise<string[]> {
  await assertPasswordAndCode(userId, password, code, now);
  const { shown, hashes } = newRecoveryCodes();
  const { count } = await db.user.updateMany({ where: { id: userId, totpEnabledAt: { not: null } }, data: { recoveryCodes: hashes } });
  if (count !== 1) throw new AuthError("WRONG_CODE");
  await recordAudit({ actorId: userId, action: "twoStep.codes", entityType: "User", entityId: userId });
  return shown;
}
