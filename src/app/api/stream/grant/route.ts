import { z } from "zod";
import { createRateLimiter } from "@/lib/rate-limit";
import { getClientIp } from "@/server/auth/client-ip";
import { readSessionToken } from "@/server/auth/cookies";
import { getSessionUser } from "@/server/auth/session";
import { isSameOrigin } from "@/server/http/origin";
import { logUnexpected } from "@/server/log";
import { BEAT_SEC, GRANT_TTL_MS, issueGrant, renewGrant, type Refused, type Refusal } from "@/server/video/grants";

export const dynamic = "force-dynamic";

const issueBody = z.object({ lessonId: z.string().min(1).max(64), native: z.boolean(), takeOver: z.boolean() });
const renewBody = z.object({ token: z.string().min(1).max(100) });

// Grants cost a few queries each. Without an account the limit is per address, which many share.
const limits = {
  account: createRateLimiter({ max: 40, windowMs: 60_000 }),
  address: createRateLimiter({ max: 200, windowMs: 60_000 }),
};

const STATUS: Record<Refusal, number> = { login: 401, none: 404, preparing: 409, elsewhere: 409, tooFast: 429, expired: 410 };

function json(status: number, data: unknown, retryAfterSec?: number): Response {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (retryAfterSec !== undefined) headers["Retry-After"] = String(retryAfterSec);
  return Response.json(data, { status, headers });
}

function refuse(r: Refused): Response {
  return json(STATUS[r.why], { error: r.why, retryAfterSec: r.retryAfterSec }, r.retryAfterSec);
}

/** Asks for permission to play a lesson's video (see src/server/video/grants.ts). */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  const body = issueBody.safeParse(await request.json().catch(() => null));
  if (!body.success) return json(400, { error: "invalid" });
  // Only iPhones and old iPads lack MediaSource; nobody else gets a grant that hands out the real key.
  if (body.data.native && !/\b(iPhone|iPad|iPod)\b/.test(request.headers.get("user-agent") ?? "")) return json(400, { error: "invalid" });
  try {
    const sessionToken = await readSessionToken();
    const user = await getSessionUser(sessionToken);
    const ip = getClientIp(request.headers.get("x-forwarded-for"));
    const hit = user ? limits.account.hit(user.id) : limits.address.hit(ip);
    if (!hit.allowed) return json(429, { error: "busy" }, Math.ceil(hit.retryAfterMs / 1000));
    const result = await issueGrant({ ...body.data, user, sessionToken, ip });
    if (!result.ok) return refuse(result);
    const { token, videoId, durationSec } = result;
    return json(200, { token, videoId, durationSec, ttlSec: GRANT_TTL_MS / 1000, beatSec: BEAT_SEC });
  } catch (e) {
    logUnexpected("stream.grant", e);
    return json(500, { error: "generic" });
  }
}

/** Keeps a grant alive while its video plays, or says why it ended. */
export async function PUT(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  const body = renewBody.safeParse(await request.json().catch(() => null));
  if (!body.success) return json(400, { error: "invalid" });
  try {
    const sessionToken = await readSessionToken();
    const result = await renewGrant(body.data.token, { user: await getSessionUser(sessionToken), sessionToken });
    return result.ok ? json(200, { ttlSec: GRANT_TTL_MS / 1000 }) : refuse(result);
  } catch (e) {
    logUnexpected("stream.renew", e);
    return json(500, { error: "generic" });
  }
}
