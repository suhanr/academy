import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { isSameOrigin } from "@/server/http/origin";
import { logUnexpected } from "@/server/log";
import { CourseError } from "@/server/courses/errors";
import { replaceMedia } from "@/server/media/service";
import { MAX_IMAGE_BYTES } from "@/server/media/sniff";

export const dynamic = "force-dynamic";

function json(status: number, data: unknown): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Replaces the file of an existing library image (multipart field "file"); its id and uses stay. */
export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  let admin;
  try {
    admin = await requireAdmin();
  } catch (e) {
    if (e instanceof ForbiddenError) return json(403, { error: "forbidden" });
    throw e;
  }
  const { id } = await ctx.params;
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES + 64 * 1024) return json(413, { error: "too_large" });
  try {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) return json(400, { error: "invalid" });
    const item = await replaceMedia(id, Buffer.from(await file.arrayBuffer()), file.name, admin.id);
    return json(200, { item });
  } catch (e) {
    if (e instanceof CourseError) {
      if (e.code === "NOT_FOUND") return json(404, { error: "not_found" });
      return json(e.message.includes("large") ? 413 : 400, { error: e.message.includes("large") ? "too_large" : "unsupported" });
    }
    logUnexpected("media.replace", e);
    return json(500, { error: "generic" });
  }
}
