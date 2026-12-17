import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/tokens";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "ADMIN";
};

export const SESSION_TTL_DAYS = 30;
/** A student may be signed in on this many devices at once; the next login signs the oldest one out. */
export const MAX_DEVICES = 2;
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

/**
 * Creates a session and returns the raw token. Only its sha256 is stored. Students keep at most
 * MAX_DEVICES live sessions: logging in on another device ends the oldest ones. Admins are exempt.
 */
export async function createSession(
  userId: string,
  meta: { ip?: string; userAgent?: string } = {},
  now: Date = new Date(),
): Promise<string> {
  const rawToken = randomToken();
  await db.$transaction(async (tx) => {
    // Serialise logins of one user so two simultaneous logins cannot both skip the cleanup.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (user?.role === "STUDENT") {
      const live = await tx.session.findMany({
        where: { userId, expiresAt: { gt: now } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      });
      const stale = live.slice(MAX_DEVICES - 1).map((s) => s.id);
      if (stale.length > 0) await tx.session.deleteMany({ where: { id: { in: stale } } });
    }
    await tx.session.create({
      data: {
        userId,
        tokenHash: sha256(rawToken),
        expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
        ip: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
      },
    });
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

export type DeviceRow = {
  id: string;
  current: boolean;
  ip: string | null;
  userAgent: string | null;
  createdAt: Date;
};

/** The user's live sessions, newest first; `current` marks the one belonging to `rawToken`. */
export async function listDevices(userId: string, rawToken: string | undefined, now: Date = new Date()): Promise<DeviceRow[]> {
  const currentHash = rawToken ? sha256(rawToken) : null;
  const rows = await db.session.findMany({
    where: { userId, expiresAt: { gt: now } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, tokenHash: true, ip: true, userAgent: true, createdAt: true },
  });
  return rows.map(({ tokenHash, ...r }) => ({ ...r, current: tokenHash === currentHash }));
}

/** Ends one of the user's own sessions (never anybody else's). Returns whether one was removed. */
export async function revokeDevice(userId: string, sessionId: string): Promise<boolean> {
  if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > 64) return false;
  const { count } = await db.session.deleteMany({ where: { id: sessionId, userId } });
  return count > 0;
}

/** "Chrome · Windows", from a User-Agent header; "" when it says nothing useful. */
export function describeUserAgent(ua: string | null): string {
  if (!ua) return "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\/|CriOS/.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" · ");
}
