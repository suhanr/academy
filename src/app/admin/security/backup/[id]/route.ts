import { Readable } from "node:stream";
import { recordAudit } from "@/server/audit";
import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { openBackup } from "@/server/backup/service";

export const dynamic = "force-dynamic";

const refuse = (status: number, message: string) => new Response(message, { status, headers: { "Cache-Control": "no-store" } });

/** The encrypted backup file, for an admin to keep somewhere else. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  let actorId: string;
  try {
    actorId = (await requireAdmin()).id;
  } catch (e) {
    if (e instanceof ForbiddenError) return refuse(403, "Forbidden");
    throw e;
  }
  const { id } = await ctx.params;
  const backup = await openBackup(id);
  if (!backup) return refuse(404, "Not found");
  await recordAudit({ actorId, action: "backup.download", entityType: "Backup", entityId: id });
  return new Response(Readable.toWeb(backup.stream) as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(backup.size),
      "Content-Disposition": `attachment; filename="${backup.fileName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
