import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/server/auth/guards";
import { LearnError } from "@/server/learning/errors";
import { requireLessonAccess } from "@/server/learning/access";
import { hlsDir, isStreamFile, isVideoId } from "@/server/video/storage";

export const dynamic = "force-dynamic";

const NOT_FOUND = () => new Response("Not found", { status: 404 });

/**
 * Serves the encrypted HLS playlist, its segments and the AES key of one video, only to a signed-in
 * admin or a student enrolled in the lesson's course. The key is answered from the database and is
 * never part of the static files.
 */
export async function GET(_request: Request, ctx: { params: Promise<{ videoId: string; file: string }> }): Promise<Response> {
  const { videoId, file } = await ctx.params;
  if (!isVideoId(videoId) || (file !== "enc.key" && !isStreamFile(file))) return NOT_FOUND();

  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });

  const video = await db.video.findUnique({ where: { id: videoId }, select: { status: true, keyHex: true, lessonId: true } });
  if (!video || video.status !== "READY") return NOT_FOUND();
  try {
    await requireLessonAccess(user, video.lessonId);
  } catch (e) {
    if (e instanceof LearnError) return NOT_FOUND();
    throw e;
  }

  if (file === "enc.key") {
    return new Response(Buffer.from(video.keyHex, "hex"), {
      headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store" },
    });
  }

  const full = path.join(hlsDir(videoId), file);
  const info = await stat(full).catch(() => null);
  if (!info?.isFile()) return NOT_FOUND();
  const isPlaylist = file === "index.m3u8";
  return new Response(Readable.toWeb(createReadStream(full)) as ReadableStream, {
    headers: {
      "Content-Type": isPlaylist ? "application/vnd.apple.mpegurl" : "video/mp2t",
      "Content-Length": String(info.size),
      "Cache-Control": isPlaylist ? "private, no-store" : "private, max-age=600",
    },
  });
}
