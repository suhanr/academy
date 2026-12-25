import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { addLessonFile } from "@/server/builder/content";
import { CourseError } from "@/server/courses/errors";
import { MAX_LESSON_FILE_BYTES } from "@/server/files/storage";
import { isSameOrigin } from "@/server/http/origin";
import { logUnexpected } from "@/server/log";

export const dynamic = "force-dynamic";

function json(status: number, data: unknown): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Adds a file to a lesson: `?lessonId=&name=`, the bytes as the raw body (small enough for one request). */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  let admin;
  try {
    admin = await requireAdmin();
  } catch (e) {
    if (e instanceof ForbiddenError) return json(403, { error: "forbidden" });
    throw e;
  }
  const params = new URL(request.url).searchParams;
  const lessonId = params.get("lessonId") ?? "";
  const name = params.get("name") ?? "";
  if (!lessonId || lessonId.length > 64 || !name || name.length > 300) return json(400, { error: "invalid" });
  const declared = Number(request.headers.get("content-length"));
  if (!Number.isFinite(declared) || declared < 1 || declared > MAX_LESSON_FILE_BYTES) return json(413, { error: "too_large" });
  try {
    return json(200, { file: await addLessonFile(lessonId, name, Buffer.from(await request.arrayBuffer()), admin.id) });
  } catch (e) {
    if (e instanceof CourseError) return e.code === "NOT_FOUND" ? json(404, { error: "not_found" }) : json(400, { error: e.message === "too many files" ? "too_many" : "unsupported" });
    logUnexpected("lessonFiles.add", e);
    return json(500, { error: "generic" });
  }
}
