import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/server/auth/guards";
import { LESSON_FILE_TYPES, lessonFilePath, lessonFileSize } from "@/server/files/storage";
import { requireLessonAccess } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const NOT_FOUND = () => new Response("Not found", { status: 404, headers: NO_STORE });

const extensionOf = (name: string) => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1]?.toLowerCase() ?? "";

/** The file's own name, safe for a header; Bangla names travel in filename*. */
function disposition(fileName: string): string {
  const name = fileName
    .replace(/[\u0000-\u001f\u007f]+|["/\\]/g, "_")
    // Characters that turn the reading direction round can make "exe" look like "pdf".
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .toWellFormed()
    .slice(0, 200);
  const extension = extensionOf(name);
  const plain = /^[\x20-\x7e]+$/.test(name) ? name : `file${extension ? `.${extension}` : ""}`;
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`;
}

/** Downloads a lesson's file, for people who may open that lesson. Always a download, never shown on this site. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401, headers: NO_STORE });
  const { id } = await ctx.params;
  if (id.length > 64) return NOT_FOUND();
  const file = await db.lessonFile.findUnique({ where: { id }, select: { id: true, lessonId: true, fileName: true } });
  if (!file) return NOT_FOUND();
  try {
    await requireLessonAccess(user, file.lessonId);
  } catch (e) {
    if (e instanceof LearnError) return NOT_FOUND();
    throw e;
  }
  const size = await lessonFileSize(file.id);
  if (size === null) return NOT_FOUND();
  return new Response(Readable.toWeb(createReadStream(lessonFilePath(file.id))) as ReadableStream, {
    headers: {
      ...NO_STORE,
      "Content-Type": LESSON_FILE_TYPES[extensionOf(file.fileName)] ?? "application/octet-stream",
      "Content-Length": String(size),
      "Content-Disposition": disposition(file.fileName),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
