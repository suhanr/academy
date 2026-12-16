import type { User } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { AuthError } from "./errors";
import { assertPasswordStrength, normalizeEmail } from "./service";

const inputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().transform(normalizeEmail).pipe(z.string().email().max(254)),
});

/**
 * Creates an ADMIN account, or upgrades the existing account with that email to ADMIN:
 * the email is marked verified and the supplied password replaces the old one (existing
 * sessions are revoked because the credentials changed). An existing user keeps their name.
 */
export async function createAdminUser(input: { name: string; email: string; password: string }): Promise<User> {
  const parsed = inputSchema.safeParse({ name: input?.name, email: input?.email });
  if (!parsed.success) throw new AuthError("INVALID_INPUT");
  assertPasswordStrength(input.password);
  const { name, email } = parsed.data;

  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  return db.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      create: { email, name, passwordHash, role: "ADMIN", emailVerifiedAt: now },
      update: { role: "ADMIN", emailVerifiedAt: now, passwordHash },
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
    return user;
  });
}
