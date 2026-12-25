import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { recordAudit } from "@/server/audit";
import { LearnError } from "@/server/learning/errors";

// Without letters and digits that look alike, because it is read out on the phone.
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

function newPassword(): string {
  const group = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

/**
 * A new password for a student who forgot theirs and cannot get a mail. Returned once, stored only as
 * a hash. Every device is signed out and links from older mails stop working. Never for an admin
 * account: taking one of those over must not be a click away.
 */
export async function setTemporaryPassword(userId: string, actorId: string): Promise<string> {
  const password = newPassword();
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({ where: { id: userId, role: "STUDENT" }, data: { passwordHash } });
    if (count !== 1) throw new LearnError("NOT_FOUND", "no such student");
    await tx.session.deleteMany({ where: { userId } });
    await tx.loginChallenge.deleteMany({ where: { userId } });
    await tx.emailToken.deleteMany({ where: { userId, type: "RESET", usedAt: null } });
    await recordAudit({ actorId, action: "student.password", entityType: "User", entityId: userId }, tx);
  });
  return password;
}
