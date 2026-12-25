import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { maskKey } from "@/lib/video-key";
import { getClientIp } from "@/server/auth/client-ip";
import { readSessionToken } from "@/server/auth/cookies";
import { getSessionUser } from "@/server/auth/session";
import { cutOff, isNativeToken, openGrant, type OwnGrant } from "@/server/video/grants";
import { createPacer, CROWD_PACE, PERSON_PACE, type Verdict } from "@/server/video/pace";
import { hlsDir, isStreamFile, isVideoId } from "@/server/video/storage";
import { SEGMENT_SEC } from "@/server/video/transcode";

export const dynamic = "force-dynamic";

const NOT_FOUND = () => new Response("Not found", { status: 404 });

const people = createPacer(PERSON_PACE);
const crowds = createPacer(CROWD_PACE);

/** A student has one budget, whatever the number of grants; an admin one per video. */
function pace(grant: OwnGrant, admin: boolean, file: string, ip: string): Verdict {
  const item = `${grant.video.id}/${file}`;
  if (grant.userId !== null) return people.take(admin ? `a:${grant.userId}:${grant.video.id}` : `u:${grant.userId}`, item, SEGMENT_SEC);
  const own = people.take(`g:${grant.id}`, item, SEGMENT_SEC);
  return own.ok ? crowds.take(`ip:${ip}`, item, SEGMENT_SEC) : { ...own, tooFast: false };
}

/** The iPhone's own player gives up on a 429, so its request waits here for up to ten seconds. */
async function pacePatiently(take: () => Verdict): Promise<Verdict> {
  const until = Date.now() + 10_000;
  for (;;) {
    const verdict = take();
    if (verdict.ok || verdict.tooFast) return verdict;
    const waitMs = verdict.retryAfterSec * 1000;
    if (Date.now() + waitMs > until) return verdict;
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

/**
 * Serves the encrypted HLS playlist, its segments and the AES key of one video, only for a live
 * playback grant (`?g=`) that was given to this very browser for this video; the grant also checks
 * the enrolment again. Everything else gets the same 403, whatever the reason. Segments come no
 * faster than a person can watch, and the key is masked with the grant's token.
 */
export async function GET(request: Request, ctx: { params: Promise<{ videoId: string; file: string }> }): Promise<Response> {
  const { videoId, file } = await ctx.params;
  if (!isVideoId(videoId) || (file !== "enc.key" && !isStreamFile(file))) return NOT_FOUND();

  const token = new URL(request.url).searchParams.get("g") ?? "";
  const sessionToken = await readSessionToken();
  const user = await getSessionUser(sessionToken);
  const grant = await openGrant(token, videoId, { user, sessionToken });
  if (!grant) return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });

  if (file === "enc.key") {
    const key = Buffer.from(grant.video.keyHex, "hex");
    return new Response(isNativeToken(token) ? key : await maskKey(key, token), {
      headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store" },
    });
  }

  const full = path.join(hlsDir(videoId), file);
  const info = await stat(full).catch(() => null);
  if (!info?.isFile()) return NOT_FOUND();

  if (file === "index.m3u8") {
    const withGrant = (await readFile(full, "utf8")).replace(/^[^#\s].*$/gm, `$&?g=${token}`).replace('URI="enc.key"', `URI="enc.key?g=${token}"`);
    return new Response(withGrant, { headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "private, no-store" } });
  }

  const ip = getClientIp(request.headers.get("x-forwarded-for"));
  const take = () => pace(grant, user?.role === "ADMIN", file, ip);
  const verdict = isNativeToken(token) ? await pacePatiently(take) : take();
  if (!verdict.ok) {
    if (verdict.tooFast) await cutOff(grant, ip);
    return new Response("Too many requests", { status: 429, headers: { "Retry-After": String(verdict.retryAfterSec), "Cache-Control": "no-store" } });
  }
  return new Response(Readable.toWeb(createReadStream(full)) as ReadableStream, {
    headers: { "Content-Type": "video/mp2t", "Content-Length": String(info.size), "Cache-Control": "private, max-age=600" },
  });
}
