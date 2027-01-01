import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createRateLimiter } from "@/lib/rate-limit";
import { randomToken, sha256 } from "@/lib/tokens";
import { logUnexpected } from "@/server/log";
import { getMailer, mailEnabled, type Mailer } from "@/server/mail/mailer";
import { rememberDevice, type SignInMeta } from "./devices";
import { AuthError } from "./errors";
import { createSession, type SessionUser } from "./session";
import { openChallenge, passChallenge, resetTwoStepRateLimits } from "./two-step";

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

/** Both tokens go into cookies; only their sha256 is stored. */
export type SignedIn = { sessionToken: string; deviceToken: string; user: SessionUser };

/** The end of every way in: a fresh session, and the browser remembered. */
async function signIn(user: SessionUser, meta: SignInMeta, deps: AuthDeps): Promise<SignedIn> {
  const deviceToken = await rememberDevice(user, meta, deps.mailer, deps.now());
  const sessionToken = await createSession(user.id, meta, deps.now());
  return { sessionToken, deviceToken, user };
}

/** Given when the account is opened by admission to a live course. */
export type AdmissionDetails = { phone: string; occupation: string; district: string };

/**
 * Opens a student account. With mail on, the person must follow the emailed link before the first
 * login. While mail is off nobody could, so the account works at once and the person is signed in;
 * it stays marked unverified and has to verify (or reset the password) once mail is switched on.
 * An account opened by admission never waits for a mail: the owner knows that person by their phone
 * number and payment.
 */
export async function registerUser(
  input: { name: string; email: string; password: string; ip?: string; userAgent?: string; deviceToken?: string; admission?: AdmissionDetails },
  deps: AuthDeps = defaultAuthDeps(),
): Promise<{ userId: string; signedIn: SignedIn | null }> {
  const parsed = registerSchema.safeParse({ name: input?.name, email: input?.email });
  if (!parsed.success) throw new AuthError("INVALID_INPUT");
  assertPasswordStrength(input.password);
  const { name, email } = parsed.data;
  // Reserve a slot synchronously (no await before this line). Each registration runs bcrypt and
  // sends mail, so it is capped per client IP; a form with a mistake in it costs nothing and does
  // not count. The server action always passes the IP.
  if (input.ip !== undefined && !limiters.register.hit(input.ip).allowed) throw new AuthError("RATE_LIMITED");

  if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new AuthError("EMAIL_TAKEN");
  }

  const passwordHash = await hashPassword(input.password);
  const withMail = mailEnabled(deps.mailer) && !input.admission;
  const rawToken = randomToken();
  const now = deps.now();

  let userId: string;
  try {
    const user = await db.user.create({
      data: {
        email,
        name,
        passwordHash,
        ...input.admission,
        emailTokens: withMail
          ? {
              create: {
                type: "VERIFY",
                tokenHash: sha256(rawToken),
                expiresAt: new Date(now.getTime() + VERIFY_TTL_MS),
              },
            }
          : undefined,
      },
      select: { id: true },
    });
    userId = user.id;
  } catch (e) {
    // Lost a race with a concurrent registration of the same address.
    if (isUniqueViolation(e)) throw new AuthError("EMAIL_TAKEN");
    throw e;
  }

  if (!withMail) {
    const meta = { ip: input.ip ?? "unknown", userAgent: input.userAgent, deviceToken: input.deviceToken };
    return { userId, signedIn: await signIn({ id: userId, name, email, role: "STUDENT" }, meta, deps) };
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
    // Deleting the user cascades to its EmailToken rows. A user who verified in the meantime stays.
    try {
      await db.user.deleteMany({ where: { id: userId, emailVerifiedAt: null } });
    } catch (cleanupError) {
      logUnexpected("registerUser rollback", cleanupError);
    }
    throw mailError;
  }

  return { userId, signedIn: null };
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

// All limiters are in-memory (see src/lib/rate-limit.ts). A slot is always reserved BEFORE the
// slow async work (bcrypt, DB, mail), so concurrent requests cannot slip past a check-then-record gap.
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Room for a whole class on one Wi-Fi, or many phones behind one address of a mobile operator. */
export const PER_IP = { logins: 100, registrations: 60 };

function newLimiters() {
  return {
    // At most 5 password checks per email+ip per 15 minutes.
    login: createRateLimiter({ max: 5, windowMs: 15 * MINUTE }),
    // Password checks per ip (any email) per 15 minutes: rotating emails still runs bcrypt.
    loginIp: createRateLimiter({ max: PER_IP.logins, windowMs: 15 * MINUTE }),
    // Registrations (bcrypt + mail) per ip per hour.
    register: createRateLimiter({ max: PER_IP.registrations, windowMs: HOUR }),
    // At most 3 password-reset mails per normalized email per hour.
    resetRequest: createRateLimiter({ max: 3, windowMs: HOUR }),
    // At most 10 password-reset mails per ip per hour (any email).
    resetRequestIp: createRateLimiter({ max: 10, windowMs: HOUR }),
    // At most 10 reset-token submissions per ip per hour.
    resetConsume: createRateLimiter({ max: 10, windowMs: HOUR }),
  };
}
let limiters = newLimiters();
/** Forgets all auth rate-limit history (login, register, reset, codes). Intended for tests. */
export function resetAuthRateLimits(): void {
  limiters = newLimiters();
  resetTwoStepRateLimits();
}

// A real bcrypt hash at the configured cost, compared against when the email is unknown so
// that response time does not reveal whether an account exists. Created once, lazily.
let dummyHash: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomToken());
  return dummyHash;
}

/** Signed in, or (two-step login) the token of the still open second step and no session yet. */
export type LoginResult = SignedIn | { challengeToken: string };

export async function login(input: { email: string; password: string } & SignInMeta, deps: AuthDeps = defaultAuthDeps()): Promise<LoginResult> {
  if (typeof input?.email !== "string" || typeof input.password !== "string") {
    throw new AuthError("INVALID_CREDENTIALS");
  }
  const email = normalizeEmail(input.email);
  const key = `${email}|${input.ip}`;

  // Reserve an attempt synchronously (no await before this line). Wrong passwords and unknown
  // emails simply leave the reservation counted; a correct password gives the slots back.
  if (!limiters.login.hit(key).allowed) throw new AuthError("RATE_LIMITED");
  // Also reserve against the per-IP budget so rotating emails cannot get unlimited bcrypt checks.
  // It is never reset on success: a successful login must not refill an attacker's budget.
  if (!limiters.loginIp.hit(input.ip).allowed) throw new AuthError("RATE_LIMITED");

  const user = await db.user.findUnique({ where: { email } });
  const passwordOk = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !passwordOk) throw new AuthError("INVALID_CREDENTIALS");

  // The password was correct: clear the counter, including for the unverified case so that
  // repeated correct-password attempts never accumulate toward a block.
  limiters.login.reset(key);
  // Only someone who proved they know the password learns the account is unverified. While mail is
  // off nobody can verify, so such an account works like any other. A phone number means admission.
  if (!user.emailVerifiedAt && !user.phone && mailEnabled(deps.mailer)) throw new AuthError("EMAIL_NOT_VERIFIED");

  if (user.totpEnabledAt) return { challengeToken: await openChallenge(user.id, deps.now()) };
  return signIn({ id: user.id, name: user.name, email: user.email, role: user.role }, input, deps);
}

/** The second step: a code from the authenticator app, or a recovery code. */
export async function finishLogin(challengeToken: string, code: string, meta: SignInMeta, deps: AuthDeps = defaultAuthDeps()): Promise<SignedIn> {
  return signIn(await passChallenge(challengeToken, code, meta.ip, deps.now()), meta, deps);
}

/**
 * Emails a password-reset link if the account exists. Always resolves the same way, whether
 * the address is unknown, unverified, rate limited or the mail fails, so it cannot be used
 * to discover which emails have accounts. With mail switched off no link can go out at all: that
 * is said openly, before the address is even looked at.
 */
export async function requestPasswordReset(
  email: string,
  deps: AuthDeps = defaultAuthDeps(),
  ip?: string,
): Promise<void> {
  if (typeof email !== "string") return;
  if (!mailEnabled(deps.mailer)) throw new AuthError("MAIL_UNAVAILABLE");
  const normalized = normalizeEmail(email);

  // Reserve slots synchronously (no await before these lines), like login does. The per-IP
  // bucket goes first so an IP that is already blocked cannot burn a victim's per-email budget.
  if (ip !== undefined && !limiters.resetRequestIp.hit(ip).allowed) return;
  if (!limiters.resetRequest.hit(normalized).allowed) return;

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
    logUnexpected("requestPasswordReset mail", mailError);
    try {
      await db.emailToken.deleteMany({ where: { id: row.id } });
    } catch (cleanupError) {
      logUnexpected("requestPasswordReset token cleanup", cleanupError);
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
  ip?: string,
): Promise<void> {
  if (typeof token !== "string" || token.length === 0) throw new AuthError("INVALID_TOKEN");
  // Reserve a slot synchronously (no await before this line): token guesses and bcrypt are capped per IP.
  if (ip !== undefined && !limiters.resetConsume.hit(ip).allowed) throw new AuthError("RATE_LIMITED");
  // Validate first so a weak password does not burn the (single-use) token.
  assertPasswordStrength(newPassword);
  const now = deps.now();
  const tokenHash = sha256(token);

  // Cheap lookup before the expensive bcrypt hash, so junk tokens cannot make us burn CPU.
  // The transaction below still claims the token atomically.
  const live = await db.emailToken.findFirst({
    where: { tokenHash, type: "RESET", usedAt: null, expiresAt: { gt: now } },
    select: { id: true },
  });
  if (!live) throw new AuthError("INVALID_TOKEN");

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
    // Following the emailed link proves the person controls the mailbox, so an account whose
    // verification link expired is not stranded.
    await tx.user.updateMany({ where: { id: row.userId, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
    // Any other outstanding reset links for this user die with this one.
    await tx.emailToken.deleteMany({ where: { userId: row.userId, type: "RESET", usedAt: null } });
    // Same effect as destroyAllSessions(userId), but atomic with the password change. A login that
    // waits for its code was opened with the old password, so it ends too.
    await tx.session.deleteMany({ where: { userId: row.userId } });
    await tx.loginChallenge.deleteMany({ where: { userId: row.userId } });
  });
}
