import type { User } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { recordAudit } from "@/server/audit";
import { recordSecurityEvent } from "@/server/security/events";
import { AuthError } from "./errors";
import { assertPasswordStrength, normalizeEmail } from "./service";
import { clearTwoStep } from "./two-step";

const inputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().transform(normalizeEmail).pipe(z.string().email().max(254)),
});

/**
 * Creates an ADMIN account, or upgrades the existing account with that email to ADMIN:
 * the email is marked verified and the supplied password replaces the old one (existing
 * sessions are revoked because the credentials changed). An existing user keeps their name.
 * Two-step login is turned off: running this on the server is the way back in for an admin who
 * lost both the phone and the recovery codes.
 */
export async function createAdminUser(input: { name: string; email: string; password: string }): Promise<User> {
  const parsed = inputSchema.safeParse({ name: input?.name, email: input?.email });
  if (!parsed.success) throw new AuthError("INVALID_INPUT");
  assertPasswordStrength(input.password);
  const { name, email } = parsed.data;

  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  const { user, hadTwoStep } = await db.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { email }, select: { totpEnabledAt: true } });
    const { id } = await tx.user.upsert({
      where: { email },
      create: { email, name, passwordHash, role: "ADMIN", emailVerifiedAt: now },
      update: { role: "ADMIN", emailVerifiedAt: now, passwordHash },
      select: { id: true },
    });
    await tx.session.deleteMany({ where: { userId: id } });
    const user = await clearTwoStep(tx, id);
    await recordAudit({ actorId: null, action: "admin.create", entityType: "User", entityId: id }, tx);
    return { user, hadTwoStep: Boolean(before?.totpEnabledAt) };
  });
  if (hadTwoStep) await recordSecurityEvent({ kind: "TWO_STEP_OFF", userId: user.id });
  return user;
}
