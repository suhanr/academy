import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { sha256 } from "@/lib/tokens";
import { assertPasswordStrength } from "@/server/auth/service";
import { LearnError } from "@/server/learning/errors";

export async function updateName(userId: string, name: string): Promise<void> {
  const clean = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
  if (clean.length < 1 || clean.length > 100) throw new LearnError("INVALID_INPUT");
  await db.user.update({ where: { id: userId }, data: { name: clean } });
}

export type PasswordChangeOutcome = "OK" | "WRONG_CURRENT" | "WEAK";

/**
 * Changes the password after checking the current one, then signs out every other device: the
 * session with `currentToken` stays.
 */
export async function changePassword(userId: string, current: string, next: string, currentToken: string | undefined): Promise<PasswordChangeOutcome> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user || typeof current !== "string" || !(await verifyPassword(current, user.passwordHash))) return "WRONG_CURRENT";
  try {
    assertPasswordStrength(next);
  } catch {
    return "WEAK";
  }
  const passwordHash = await hashPassword(next);
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId, ...(currentToken ? { tokenHash: { not: sha256(currentToken) } } : {}) } }),
  ]);
  return "OK";
}
