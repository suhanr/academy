import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { isSameOrigin } from "@/server/http/origin";
import { LearnError } from "@/server/learning/errors";
import { logUnexpected } from "@/server/log";
import { isVideoId } from "@/server/video/storage";
import { appendChunk, CHUNK_BYTES } from "@/server/video/upload";

export const dynamic = "force-dynamic";

function json(status: number, data: unknown): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Receives chunk `?index=n` of an upload as the raw request body. */
export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  try {
    await requireAdmin();
  } catch (e) {
    if (e instanceof ForbiddenError) return json(403, { error: "forbidden" });
    throw e;
  }
  const { id } = await ctx.params;
  const index = Number(new URL(request.url).searchParams.get("index"));
  if (!isVideoId(id) || !Number.isInteger(index)) return json(400, { error: "invalid" });
  const declared = Number(request.headers.get("content-length"));
  if (!Number.isFinite(declared) || declared < 1 || declared > CHUNK_BYTES) return json(413, { error: "too_large" });
  try {
    const data = Buffer.from(await request.arrayBuffer());
    const { nextChunk } = await appendChunk(id, index, data);
    return json(200, { nextChunk });
  } catch (e) {
    if (e instanceof LearnError) return json(e.code === "NOT_FOUND" ? 404 : e.code === "VIDEO_STATE" ? 409 : 400, { error: e.code });
    logUnexpected("videos.chunk", e);
    return json(500, { error: "generic" });
  }
}
