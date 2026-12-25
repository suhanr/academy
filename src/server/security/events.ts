import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logUnexpected } from "@/server/log";

/** What the owner is told about. Text for each kind: `security.event.<KIND>` in the dictionaries. */
export const SECURITY_EVENTS = [
  "FAST_DOWNLOAD", // a video was fetched far faster than anyone can watch; the player was cut off
  "NEW_DEVICE", // a sign-in from a browser this account never used before
  "ADMIN_LOGIN", // an admin signed in
  "TWO_STEP_ON",
  "TWO_STEP_OFF",
  "TWO_STEP_FAILED", // right password, wrong code, until the attempt was closed
  "RECOVERY_CODE_USED",
  "BACKUP_FAILED",
] as const;
export type SecurityEventKind = (typeof SECURITY_EVENTS)[number];

/** These need the owner's attention and count in the sidebar badge; the rest are only listed. */
export const ALERT_EVENTS: readonly SecurityEventKind[] = ["FAST_DOWNLOAD", "TWO_STEP_FAILED", "RECOVERY_CODE_USED", "BACKUP_FAILED"];

/** Records an event. Never throws: a full log must not break signing in or watching. */
export async function recordSecurityEvent(event: { kind: SecurityEventKind; userId?: string | null; ip?: string | null; meta?: Record<string, unknown> }): Promise<void> {
  try {
    await db.securityEvent.create({
      data: {
        kind: event.kind,
        userId: event.userId ?? null,
        ip: event.ip ?? null,
        meta: event.meta === undefined ? undefined : (event.meta as Prisma.InputJsonObject),
      },
    });
  } catch (e) {
    logUnexpected("recordSecurityEvent", e);
  }
}

export async function countUnseenEvents(): Promise<number> {
  return db.securityEvent.count({ where: { seenAt: null, kind: { in: [...ALERT_EVENTS] } } });
}
