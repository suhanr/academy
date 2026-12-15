import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/tokens";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "ADMIN";
};

export const SESSION_TTL_DAYS = 30;
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

/** Creates a session and returns the raw token. Only its sha256 is stored. */
export async function createSession(
  userId: string,
  meta: { ip?: string; userAgent?: string } = {},
  now: Date = new Date(),
): Promise<string> {
  const rawToken = randomToken();
  await db.session.create({
    data: {
      userId,
      tokenHash: sha256(rawToken),
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    },
  });
  return rawToken;
}

export async function getSessionUser(
  rawToken: string | undefined,
  now: Date = new Date(),
): Promise<SessionUser | null> {
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);
  const session = await db.session.findUnique({
    where: { tokenHash },
    select: {
      expiresAt: true,
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  });
  if (!session) return null;
  if (session.expiresAt <= now) {
    // Best-effort cleanup; an expired session is rejected either way.
    await db.session.deleteMany({ where: { tokenHash } }).catch(() => undefined);
    return null;
  }
  return session.user;
}

export async function destroySession(rawToken: string): Promise<void> {
  await db.session.deleteMany({ where: { tokenHash: sha256(rawToken) } });
}

export async function destroyAllSessions(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}
