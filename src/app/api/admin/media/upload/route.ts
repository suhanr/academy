import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { CourseError } from "@/server/courses/errors";
import { isSameOrigin } from "@/server/http/origin";
import { logUnexpected } from "@/server/log";
import { appendMediaChunk, beginMediaUpload, CHUNK_BYTES, finishMediaUpload } from "@/server/media/upload";

export const dynamic = "force-dynamic";
// Probing and repacking a big video can take a while.
export const maxDuration = 600;

function json(status: number, data: unknown): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function adminOr403() {
  try {
    return await requireAdmin();
  } catch (e) {
    if (e instanceof ForbiddenError) return null;
    throw e;
  }
}

function fail(e: unknown, where: string): Response {
  if (e instanceof CourseError) {
    if (e.code === "NOT_FOUND") return json(404, { error: "not_found" });
    return json(400, { error: e.message === "unsupported" ? "unsupported" : "invalid" });
  }
  logUnexpected(where, e);
  return json(500, { error: "generic" });
}

/**
 * Chunked upload, so a file of any size gets through the 5 MB request limit of the web server:
 *   POST {action:"begin"}                                   -> {uploadId}
 *   PUT  ?id=<uploadId>&offset=<bytes already sent>  (raw)   -> {received}
 *   POST {action:"finish", uploadId, name, replaceId?}      -> {item}
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  const admin = await adminOr403();
  if (!admin) return json(403, { error: "forbidden" });
  let body: { action?: unknown; uploadId?: unknown; name?: unknown; replaceId?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "invalid" });
  }
  try {
    if (body.action === "begin") return json(200, { uploadId: await beginMediaUpload(), chunkBytes: CHUNK_BYTES });
    if (body.action === "finish" && typeof body.uploadId === "string" && typeof body.name === "string") {
      const replaceId = typeof body.replaceId === "string" && body.replaceId ? body.replaceId : undefined;
      return json(200, { item: await finishMediaUpload(body.uploadId, body.name, admin.id, replaceId) });
    }
    return json(400, { error: "invalid" });
  } catch (e) {
    return fail(e, "media.upload");
  }
}

export async function PUT(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  if (!(await adminOr403())) return json(403, { error: "forbidden" });
  const params = new URL(request.url).searchParams;
  const uploadId = params.get("id") ?? "";
  const offset = Number(params.get("offset"));
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > CHUNK_BYTES) return json(413, { error: "too_large" });
  try {
    const data = Buffer.from(await request.arrayBuffer());
    return json(200, { received: await appendMediaChunk(uploadId, offset, data) });
  } catch (e) {
    return fail(e, "media.chunk");
  }
}
