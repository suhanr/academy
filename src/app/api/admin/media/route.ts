import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { isSameOrigin } from "@/server/http/origin";
import { logUnexpected } from "@/server/log";
import { CourseError } from "@/server/courses/errors";
import { createMedia, listMedia } from "@/server/media/service";
import { MAX_IMAGE_BYTES } from "@/server/media/sniff";

export const dynamic = "force-dynamic";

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

/** The whole library (optionally filtered with ?q=), newest first. */
export async function GET(request: Request): Promise<Response> {
  if (!(await adminOr403())) return json(403, { error: "forbidden" });
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return json(200, { items: await listMedia(q) });
}

/** Adds one image (multipart field "file"). The browser sends several files as several requests. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  const admin = await adminOr403();
  if (!admin) return json(403, { error: "forbidden" });
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES + 64 * 1024) return json(413, { error: "too_large" });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return json(400, { error: "invalid" });
    const item = await createMedia(Buffer.from(await file.arrayBuffer()), file.name, admin.id);
    return json(200, { item });
  } catch (e) {
    if (e instanceof CourseError) return json(e.message.includes("large") ? 413 : 400, { error: e.message.includes("large") ? "too_large" : "unsupported" });
    logUnexpected("media.upload", e);
    return json(500, { error: "generic" });
  }
}
