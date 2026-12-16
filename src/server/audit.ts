import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  /** Ids and changed field names only: never store large text bodies here. */
  meta?: Record<string, unknown>;
};

/**
 * Appends one audit row. Pass a transaction client as `client` so the entry
 * commits (or rolls back) together with the change it describes.
 */
export async function recordAudit(
  entry: AuditEntry,
  client: PrismaClient | Prisma.TransactionClient = db,
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      meta: entry.meta === undefined ? undefined : (entry.meta as Prisma.InputJsonObject),
    },
  });
}
