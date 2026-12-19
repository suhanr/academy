import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { getMediaForServing } from "@/server/media/service";
import { openMediaStream, spritePath } from "@/server/media/storage";

/** Public: library files are course covers, instructor photos and the home page video, shown to every visitor. */
const IMAGE_CSP = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox";
const VIDEO_CSP = "default-src 'none'; media-src 'self'; sandbox";

function web(stream: ReturnType<typeof createReadStream>): ReadableStream<Uint8Array> {
  return Readable.toWeb(stream) as ReadableStream<Uint8Array>;
}

/** "bytes=a-b", "bytes=a-" or "bytes=-n" for a file of `size` bytes; null when it cannot be satisfied. */
function parseRange(header: string, size: number): { start: number; end: number } | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start: number;
  let end: number;
  if (m[1] === "") {
    const n = Number(m[2]);
    if (n === 0) return null;
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!(start <= end) || start >= size) return null;
  return { start, end };
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const media = await getMediaForServing(id);
  if (!media) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  // Links carry ?v=<time of last change>, so a versioned URL never changes meaning and may be
  // cached for good; a bare link is revalidated every few minutes.
  const cache = url.searchParams.has("v") ? "public, max-age=31536000, immutable" : "public, max-age=300";
  const common = { "Cache-Control": cache, "X-Content-Type-Options": "nosniff" };

  // The seek bar's preview sheet of a video.
  if (url.searchParams.has("sprite")) {
    if (!media.mime.startsWith("video/")) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    const info = await stat(spritePath(id)).catch(() => null);
    if (!info) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    return new Response(web(createReadStream(spritePath(id))), {
      headers: { ...common, "Content-Type": "image/jpeg", "Content-Length": String(info.size), "Content-Security-Policy": IMAGE_CSP },
    });
  }

  const isVideo = media.mime.startsWith("video/");
  const headers: Record<string, string> = { ...common, "Content-Type": media.mime, "Accept-Ranges": "bytes", "Content-Security-Policy": isVideo ? VIDEO_CSP : IMAGE_CSP };
  const range = request.headers.get("range");
  if (range) {
    const r = parseRange(range, media.size);
    if (!r) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${media.size}`, "Cache-Control": "no-store" } });
    return new Response(web(openMediaStream(id, r.start, r.end)), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${r.start}-${r.end}/${media.size}`, "Content-Length": String(r.end - r.start + 1) },
    });
  }
  if (media.size === 0) return new Response(null, { status: 200, headers: { ...headers, "Content-Length": "0" } });
  return new Response(web(openMediaStream(id, 0, media.size - 1)), { headers: { ...headers, "Content-Length": String(media.size) } });
}
