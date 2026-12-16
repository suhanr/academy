import { readMedia } from "@/server/media/service";

/** Public: library images are course covers and instructor photos, shown to every visitor. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  const media = await readMedia(id);
  if (!media) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  // Links carry ?v=<time of last change>, so a versioned URL never changes meaning and may be
  // cached for good; a bare link is revalidated every few minutes.
  const versioned = new URL(request.url).searchParams.has("v");
  return new Response(new Uint8Array(media.data), {
    headers: {
      "Content-Type": media.mime,
      "Content-Length": String(media.data.length),
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
