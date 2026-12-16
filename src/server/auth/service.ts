import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createRateLimiter } from "@/lib/rate-limit";
import { randomToken, sha256 } from "@/lib/tokens";
import { getMailer, type Mailer } from "@/server/mail/mailer";
import { AuthError } from "./errors";
import { createSession, type SessionUser } from "./session";

export { AuthError } from "./errors";

export type AuthDeps = { mailer: Mailer; now: () => Date };

export function defaultAuthDeps(): AuthDeps {
  return { mailer: getMailer(), now: () => new Date() };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const PASSWORD_MIN_CHARS = 8;
// bcrypt silently ignores everything past 72 BYTES (Bangla characters are 3 bytes each).
const PASSWORD_MAX_BYTES = 72;

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().transform(normalizeEmail).pipe(z.string().email().max(254)),
});

/** Throws WEAK_PASSWORD unless the password is >= 8 characters and <= 72 UTF-8 bytes. */
export function assertPasswordStrength(password: unknown): asserts password is string {
  if (
    typeof password !== "string" ||
    [...password].length < PASSWORD_MIN_CHARS ||
    Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES
  ) {
    throw new AuthError("WEAK_PASSWORD");
  }
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

export async function registerUser(
  input: { name: string; email: string; password: string },
  deps: AuthDeps = defaultAuthDeps(),
): Promise<{ userId: string }> {
  const parsed = registerSchema.safeParse({ name: input?.name, email: input?.email });
  if (!parsed.success) throw new AuthError("INVALID_INPUT");
  assertPasswordStrength(input.password);
  const { name, email } = parsed.data;

  if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new AuthError("EMAIL_TAKEN");
  }

  const passwordHash = await hashPassword(input.password);
  const rawToken = randomToken();
  const now = deps.now();

  let userId: string;
  try {
    const user = await db.user.create({
      data: {
        email,
        name,
        passwordHash,
        emailTokens: {
          create: {
            type: "VERIFY",
            tokenHash: sha256(rawToken),
            expiresAt: new Date(now.getTime() + VERIFY_TTL_MS),
          },
        },
      },
      select: { id: true },
    });
    userId = user.id;
  } catch (e) {
    // Lost a race with a concurrent registration of the same address.
    if (isUniqueViolation(e)) throw new AuthError("EMAIL_TAKEN");
    throw e;
  }

  try {
    await deps.mailer.send({
      to: email,
      subject: "Verify your email / আপনার ইমেইল যাচাই করুন",
      text:
        `Hello ${name},\n\nVerify your email address: ${env.APP_URL}/verify-email?token=${rawToken}\n\n` +
        `This link expires in 24 hours.\n\n` +
        `ইমেইল যাচাই করতে লিংকটি খুলুন (২৪ ঘণ্টার মধ্যে): ${env.APP_URL}/verify-email?token=${rawToken}\n`,
    });
  } catch (mailError) {
    // Roll back so the person can simply retry; never let cleanup mask the mailer error.
    // Deleting the user cascades to its EmailToken rows.
    try {
      await db.user.deleteMany({ where: { id: userId } });
    } catch (cleanupError) {
      console.error("registerUser: failed to roll back after mail failure", cleanupError);
    }
    throw mailError;
  }

  return { userId };
}

export async function verifyEmail(token: string, deps: AuthDeps = defaultAuthDeps()): Promise<void> {
  if (typeof token !== "string" || token.length === 0) throw new AuthError("INVALID_TOKEN");
  const now = deps.now();
  const tokenHash = sha256(token);

  await db.$transaction(async (tx) => {
    // Conditional update: only one of several concurrent callers can flip usedAt.
    const claimed = await tx.emailToken.updateMany({
      where: { tokenHash, type: "VERIFY", usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new AuthError("INVALID_TOKEN");
    const row = await tx.emailToken.findUniqueOrThrow({ where: { tokenHash }, select: { userId: true } });
    await tx.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: now } });
  });
}

// At most 5 password checks per email+ip per 15 minutes. A slot is reserved BEFORE the
// (slow, async) check, so concurrent requests cannot all slip past a check-then-record gap.
// In-memory: see src/lib/rate-limit.ts.
function newLoginLimiter() {
  return createRateLimiter({ max: 5, windowMs: 15 * 60 * 1000 });
}
let loginLimiter = newLoginLimiter();

// At most 3 password-reset mails per normalized email per hour (also in-memory).
function newResetRequestLimiter() {
  return createRateLimiter({ max: 3, windowMs: 60 * 60 * 1000 });
}
let resetRequestLimiter = newResetRequestLimiter();

/** Forgets all login and password-reset request history. Intended for tests. */
export function resetAuthRateLimits(): void {
  loginLimiter = newLoginLimiter();
  resetRequestLimiter = newResetRequestLimiter();
}

// A real bcrypt hash at the configured cost, compared against when the email is unknown so
// that response time does not reveal whether an account exists. Created once, lazily.
let dummyHash: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomToken());
  return dummyHash;
}

export async function login(
  input: { email: string; password: string; ip: string; userAgent?: string },
  deps: AuthDeps = defaultAuthDeps(),
): Promise<{ sessionToken: string; user: SessionUser }> {
  if (typeof input?.email !== "string" || typeof input.password !== "string") {
    throw new AuthError("INVALID_CREDENTIALS");
  }
  const email = normalizeEmail(input.email);
  const key = `${email}|${input.ip}`;

  // Reserve an attempt synchronously (no await before this line). Wrong passwords and unknown
  // emails simply leave the reservation counted; a correct password gives the slots back.
  if (!loginLimiter.hit(key).allowed) throw new AuthError("RATE_LIMITED");

  const user = await db.user.findUnique({ where: { email } });
  const passwordOk = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !passwordOk) throw new AuthError("INVALID_CREDENTIALS");

  // The password was correct: clear the counter, including for the unverified case so that
  // repeated correct-password attempts never accumulate toward a block.
  loginLimiter.reset(key);
  // Only someone who proved they know the password learns the account is unverified.
  if (!user.emailVerifiedAt) throw new AuthError("EMAIL_NOT_VERIFIED");

  const sessionToken = await createSession(user.id, { ip: input.ip, userAgent: input.userAgent }, deps.now());
  return { sessionToken, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

/**
 * Emails a password-reset link if the account exists. Always resolves the same way, whether
 * the address is unknown, unverified, rate limited or the mail fails, so it cannot be used
 * to discover which emails have accounts.
 */
export async function requestPasswordReset(email: string, deps: AuthDeps = defaultAuthDeps()): Promise<void> {
  if (typeof email !== "string") return;
  const normalized = normalizeEmail(email);

  // Reserve a slot synchronously (no await before this line), like login does.
  if (!resetRequestLimiter.hit(normalized).allowed) return;

  const user = await db.user.findUnique({ where: { email: normalized }, select: { id: true, email: true } });
  if (!user) return;

  const rawToken = randomToken();
  const row = await db.emailToken.create({
    data: {
      userId: user.id,
      type: "RESET",
      tokenHash: sha256(rawToken),
      expiresAt: new Date(deps.now().getTime() + RESET_TTL_MS),
    },
    select: { id: true, createdAt: true },
  });

  const link = `${env.APP_URL}/reset-password?token=${rawToken}`;
  try {
    await deps.mailer.send({
      to: user.email,
      subject: "Reset your password / পাসওয়ার্ড রিসেট করুন",
      text:
        `Reset your password: ${link}\n\n` +
        `This link expires in 1 hour. If you did not ask for this, ignore this email.\n\n` +
        `পাসওয়ার্ড রিসেট করতে লিংকটি খুলুন (১ ঘণ্টার মধ্যে): ${link}\n` +
        `আপনি অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন।\n`,
    });
  } catch (mailError) {
    // Log only the message: never the link, token or mail body. Drop the unusable token.
    console.error(
      "requestPasswordReset: failed to send mail:",
      mailError instanceof Error ? mailError.message : "unknown error",
    );
    try {
      await db.emailToken.deleteMany({ where: { id: row.id } });
    } catch (cleanupError) {
      console.error(
        "requestPasswordReset: failed to remove token after mail failure:",
        cleanupError instanceof Error ? cleanupError.message : "unknown error",
      );
    }
    return;
  }

  // The new link is out; retire earlier unused ones so only the newest works. Comparing
  // createdAt means two concurrent requests cannot delete each other's (newest) token.
  await db.emailToken.deleteMany({
    where: { userId: user.id, type: "RESET", usedAt: null, createdAt: { lt: row.createdAt } },
  });
}

export async function resetPassword(
  token: string,
  newPassword: string,
  deps: AuthDeps = defaultAuthDeps(),
): Promise<void> {
  if (typeof token !== "string" || token.length === 0) throw new AuthError("INVALID_TOKEN");
  // Validate first so a weak password does not burn the (single-use) token.
  assertPasswordStrength(newPassword);
  const now = deps.now();
  const tokenHash = sha256(token);
  const passwordHash = await hashPassword(newPassword);

  await db.$transaction(async (tx) => {
    // Conditional update: only one of several concurrent callers can flip usedAt.
    const claimed = await tx.emailToken.updateMany({
      where: { tokenHash, type: "RESET", usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new AuthError("INVALID_TOKEN");
    const row = await tx.emailToken.findUniqueOrThrow({ where: { tokenHash }, select: { userId: true } });
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    // Same effect as destroyAllSessions(userId), but atomic with the password change.
    await tx.session.deleteMany({ where: { userId: row.userId } });
  });
}
