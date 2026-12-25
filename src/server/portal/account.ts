import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createRateLimiter } from "@/lib/rate-limit";
import { sha256 } from "@/lib/tokens";
import { assertPasswordStrength } from "@/server/auth/service";
import { LearnError } from "@/server/learning/errors";

export async function updateName(userId: string, name: string): Promise<void> {
  const clean = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
  if (clean.length < 1 || clean.length > 100) throw new LearnError("INVALID_INPUT");
  await db.user.update({ where: { id: userId }, data: { name: clean } });
}

export type PasswordChangeOutcome = "OK" | "WRONG_CURRENT" | "WEAK" | "RATE_LIMITED";

/** Every try counts, right or wrong: each one costs a slow hash, and nobody needs more. */
export const PASSWORD_CHANGES = { max: 10, windowMs: 15 * 60 * 1000 };
const changes = createRateLimiter(PASSWORD_CHANGES);

/**
 * Changes the password after checking the current one, then signs out every other device: the
 * session with `currentToken` stays.
 */
export async function changePassword(userId: string, current: string, next: string, currentToken: string | undefined): Promise<PasswordChangeOutcome> {
  // Before the current one is looked at, so a weak new one never tells whether that was right.
  try {
    assertPasswordStrength(next);
  } catch {
    return "WEAK";
  }
  if (!changes.hit(userId).allowed) return "RATE_LIMITED";
  const user = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user || typeof current !== "string" || !(await verifyPassword(current, user.passwordHash))) return "WRONG_CURRENT";
  const passwordHash = await hashPassword(next);
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId, ...(currentToken ? { tokenHash: { not: sha256(currentToken) } } : {}) } }),
  ]);
  return "OK";
}
