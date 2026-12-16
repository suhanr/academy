import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { isSameOrigin } from "@/server/http/origin";
import { LearnError } from "@/server/learning/errors";
import { logUnexpected } from "@/server/log";
import { isVideoId } from "@/server/video/storage";
import { finishUpload } from "@/server/video/upload";

export const dynamic = "force-dynamic";

function json(status: number, data: unknown): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Marks the upload complete and queues the video for the transcoder. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  let admin;
  try {
    admin = await requireAdmin();
  } catch (e) {
    if (e instanceof ForbiddenError) return json(403, { error: "forbidden" });
    throw e;
  }
  const { id } = await ctx.params;
  if (!isVideoId(id)) return json(400, { error: "invalid" });
  try {
    await finishUpload(id, admin.id);
    return json(200, { ok: true });
  } catch (e) {
    if (e instanceof LearnError) return json(e.code === "NOT_FOUND" ? 404 : 409, { error: e.code });
    logUnexpected("videos.finish", e);
    return json(500, { error: "generic" });
  }
}
