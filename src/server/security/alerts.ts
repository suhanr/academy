import { db } from "@/lib/db";
import { ALERT_EVENTS, SECURITY_EVENTS, type SecurityEventKind } from "./events";

const UNSEEN_SHOWN = 50;
const RECENT_SHOWN = 20;

export type SecurityEventRow = { id: string; kind: SecurityEventKind | string; who: string | null; ip: string | null; meta: Record<string, unknown>; at: Date };

const select = { id: true, kind: true, ip: true, meta: true, createdAt: true, user: { select: { name: true } } } as const;
const newestFirst = [{ createdAt: "desc" as const }, { id: "desc" as const }];

/** A JSON column holds anything; only an object has fields to read. */
export function metaObject(meta: unknown): Record<string, unknown> {
  return typeof meta === "object" && meta !== null && !Array.isArray(meta) ? (meta as Record<string, unknown>) : {};
}

/** What still needs the owner's eyes (the number in the menu), and the latest of everything else. */
export async function listSecurityEvents(): Promise<{ unseen: SecurityEventRow[]; recent: SecurityEventRow[] }> {
  const waiting = { seenAt: null, kind: { in: [...ALERT_EVENTS] } };
  const [unseen, recent] = await Promise.all([
    db.securityEvent.findMany({ where: waiting, orderBy: newestFirst, take: UNSEEN_SHOWN, select }),
    db.securityEvent.findMany({ where: { NOT: waiting }, orderBy: newestFirst, take: RECENT_SHOWN, select }),
  ]);
  const row = (e: (typeof recent)[number]): SecurityEventRow => ({ id: e.id, kind: e.kind, who: e.user?.name ?? null, ip: e.ip, meta: metaObject(e.meta), at: e.createdAt });
  return { unseen: unseen.map(row), recent: recent.map(row) };
}

export const isSecurityEvent = (kind: string): kind is SecurityEventKind => (SECURITY_EVENTS as readonly string[]).includes(kind);

/** Up to the newest one the owner had on the screen: what came in since then stays unread. */
export async function markEventsSeen(upTo: Date, now: Date = new Date()): Promise<void> {
  await db.securityEvent.updateMany({ where: { seenAt: null, createdAt: { lte: upTo } }, data: { seenAt: now } });
}
