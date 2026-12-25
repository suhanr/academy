import { z } from "zod";
import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { forgetVideoLength } from "@/server/builder/content";
import { courseInfo } from "@/server/builder/info";
import { isSameOrigin } from "@/server/http/origin";
import { LearnError } from "@/server/learning/errors";
import { logUnexpected } from "@/server/log";
import { beginUpload, CHUNK_BYTES } from "@/server/video/upload";

export const dynamic = "force-dynamic";

const body = z.object({ lessonId: z.string().min(1).max(64), name: z.string().max(300), size: z.number().int() });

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

/** What the lessons of `?courseId=` hold now: the builder asks while a video is being prepared. */
export async function GET(request: Request): Promise<Response> {
  if (!(await adminOr403())) return json(403, { error: "forbidden" });
  const courseId = new URL(request.url).searchParams.get("courseId") ?? "";
  if (!courseId || courseId.length > 64) return json(400, { error: "invalid" });
  return json(200, { info: await courseInfo(courseId) });
}

/** Starts an upload: creates the Video row and tells the browser how big each chunk may be. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  const admin = await adminOr403();
  if (!admin) return json(403, { error: "forbidden" });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: "invalid" });
  try {
    // The new video replaces the old one, so a length read from the old one goes too.
    await forgetVideoLength(parsed.data.lessonId);
    const { videoId } = await beginUpload(parsed.data.lessonId, parsed.data.name, parsed.data.size, admin.id);
    return json(200, { videoId, chunkBytes: CHUNK_BYTES });
  } catch (e) {
    if (e instanceof LearnError) return json(e.code === "NOT_FOUND" ? 404 : 400, { error: e.code });
    logUnexpected("videos.begin", e);
    return json(500, { error: "generic" });
  }
}
