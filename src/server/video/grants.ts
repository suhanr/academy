import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/tokens";
import type { SessionUser } from "@/server/auth/session";
import { requireLessonAccess } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";
import { logUnexpected } from "@/server/log";
import { recordSecurityEvent } from "@/server/security/events";
import { isPublicPreviewLesson } from "@/server/study/preview";

// Permission to play one video for a few minutes. The player asks for a grant, sends its token with
// every request to the stream and renews it while it plays. A grant belongs to one signed-in
// browser; a student has one at a time, so the newest player wins and the others stop.
// Free-preview lessons give grants to anyone; those belong to nobody.

export const GRANT_TTL_MS = 5 * 60_000;
/** How often the player renews: also the time after which a replaced player knows it must stop. */
export const BEAT_SEC = 20;
/** After a download attempt the same account cannot play that video for this long. */
export const COOL_OFF_MS = 15 * 60_000;
const KEEP_MS = 24 * 60 * 60_000;
const CLEAN_EVERY_MS = 10 * 60_000;

/** Why there is no permission. The player has a message for each. */
export type Refusal = "login" | "none" | "preparing" | "elsewhere" | "tooFast" | "expired";
export type Refused = { ok: false; why: Refusal; retryAfterSec?: number };
export type Caller = { user: SessionUser | null; sessionToken: string | undefined };

const no = (why: Refusal, retryAfterSec?: number): Refused => ({ ok: false, why, retryAfterSec });

function coolOffLeft(revokedAt: Date, now: Date): number {
  return Math.max(1, Math.ceil((revokedAt.getTime() + COOL_OFF_MS - now.getTime()) / 1000));
}

async function mayLearn(user: SessionUser, lessonId: string): Promise<boolean> {
  try {
    await requireLessonAccess(user, lessonId);
    return true;
  } catch (e) {
    if (e instanceof LearnError) return false;
    throw e;
  }
}

/** iPhones without MediaSource play the stream themselves and need the real key (see the key route). */
export function isNativeToken(token: string): boolean {
  return token.startsWith("n_");
}

export async function issueGrant(
  { user, sessionToken, lessonId, native, takeOver, ip }: Caller & { lessonId: string; native: boolean; takeOver: boolean; ip: string },
  now: Date = new Date(),
): Promise<{ ok: true; token: string; videoId: string; durationSec: number | null } | Refused> {
  const owner = user && (await mayLearn(user, lessonId)) ? user : null;
  if (!owner && !(await isPublicPreviewLesson(lessonId))) return no(user ? "none" : "login");
  const video = await db.video.findUnique({ where: { lessonId }, select: { id: true, status: true, durationSec: true } });
  if (!video) return no("none");
  if (video.status !== "READY") return no("preparing");
  cleanUpNowAndThen(now);

  const token = `${native ? "n" : "m"}_${randomToken()}`;
  const data = { tokenHash: sha256(token), videoId: video.id, ip, createdAt: now, expiresAt: new Date(now.getTime() + GRANT_TTL_MS) };
  const granted = { ok: true, token, videoId: video.id, durationSec: video.durationSec } as const;
  if (!owner) {
    await db.playbackGrant.create({ data });
    return granted;
  }

  return db.$transaction(async (tx) => {
    // One at a time per account, so two players starting together cannot both stay.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`playback:${owner.id}`}))`;
    const cutOff = await tx.playbackGrant.findFirst({
      where: { userId: owner.id, videoId: video.id, revokedFor: "TOO_FAST", revokedAt: { gt: new Date(now.getTime() - COOL_OFF_MS) } },
      orderBy: { revokedAt: "desc" },
      select: { revokedAt: true },
    });
    if (cutOff?.revokedAt) return no("tooFast", coolOffLeft(cutOff.revokedAt, now));
    if (owner.role !== "ADMIN") {
      const live = { userId: owner.id, revokedAt: null };
      // A player that woke up by itself never takes the place of one that is playing now.
      if (!takeOver && (await tx.playbackGrant.findFirst({ where: { ...live, expiresAt: { gt: now } }, select: { id: true } }))) return no("elsewhere");
      // Expired ones too: a laptop that wakes up later must learn that somebody else took over.
      await tx.playbackGrant.updateMany({ where: live, data: { revokedAt: now, revokedFor: "REPLACED" } });
    }
    await tx.playbackGrant.create({ data: { ...data, userId: owner.id, sessionHash: sha256(sessionToken ?? "") } });
    return granted;
  });
}

const select = {
  id: true,
  userId: true,
  sessionHash: true,
  expiresAt: true,
  revokedAt: true,
  revokedFor: true,
  video: { select: { id: true, status: true, keyHex: true, lessonId: true, lesson: { select: { title: true } } } },
} as const;

/** The grant behind a token, only when it was given to this very browser. */
async function findOwnGrant(token: string | null, { user, sessionToken }: Caller) {
  if (!token || token.length > 100) return null;
  const grant = await db.playbackGrant.findUnique({ where: { tokenHash: sha256(token) }, select });
  if (!grant) return null;
  if (grant.userId !== null && (grant.userId !== user?.id || grant.sessionHash !== sha256(sessionToken ?? ""))) return null;
  return grant;
}
export type OwnGrant = NonNullable<Awaited<ReturnType<typeof findOwnGrant>>>;

function stillAllowed(grant: OwnGrant, user: SessionUser | null): Promise<boolean> {
  return grant.userId !== null && user ? mayLearn(user, grant.video.lessonId) : isPublicPreviewLesson(grant.video.lessonId);
}

/** For the stream: the live grant of this browser for this video, or null (no reason given). */
export async function openGrant(token: string | null, videoId: string, caller: Caller, now: Date = new Date()): Promise<OwnGrant | null> {
  const grant = await findOwnGrant(token, caller);
  if (!grant || grant.video.id !== videoId || grant.video.status !== "READY" || grant.revokedAt || grant.expiresAt <= now) return null;
  return (await stillAllowed(grant, caller.user)) ? grant : null;
}

export async function renewGrant(token: string, caller: Caller, now: Date = new Date()): Promise<{ ok: true } | Refused> {
  const grant = await findOwnGrant(token, caller);
  if (!grant) return no("expired");
  if (grant.revokedAt) {
    if (grant.revokedFor === "REPLACED") return no("elsewhere");
    if (grant.revokedFor === "TOO_FAST") return no("tooFast", coolOffLeft(grant.revokedAt, now));
    return no("none");
  }
  if (grant.expiresAt <= now) return no("expired");
  const open = { id: grant.id, revokedAt: null };
  if (!(await stillAllowed(grant, caller.user))) {
    await db.playbackGrant.updateMany({ where: open, data: { revokedAt: now, revokedFor: "ENDED" } });
    return no("none");
  }
  const { count } = await db.playbackGrant.updateMany({ where: open, data: { expiresAt: new Date(now.getTime() + GRANT_TTL_MS) } });
  // Revoked in between: the player asks again and then hears why.
  return count === 1 ? { ok: true } : no("expired");
}

/** Ends a grant that was used to download, and tells the owner once per case. */
export async function cutOff(grant: OwnGrant, ip: string, now: Date = new Date()): Promise<void> {
  const { count } = await db.playbackGrant.updateMany({ where: { id: grant.id, revokedAt: null }, data: { revokedAt: now, revokedFor: "TOO_FAST" } });
  if (count === 0) return;
  const { id: videoId, lessonId, lesson } = grant.video;
  await recordSecurityEvent({ kind: "FAST_DOWNLOAD", userId: grant.userId, ip, meta: { videoId, lessonId, lessonTitle: lesson.title } });
}

/** Rows of grants that ended a day ago tell nobody anything any more. */
export async function removeOldGrants(now: Date = new Date()): Promise<number> {
  const { count } = await db.playbackGrant.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - KEEP_MS) } } });
  return count;
}

let cleanedAt = 0;
function cleanUpNowAndThen(now: Date): void {
  if (now.getTime() - cleanedAt < CLEAN_EVERY_MS) return;
  cleanedAt = now.getTime();
  void removeOldGrants(now).catch((e) => logUnexpected("removeOldGrants", e));
}
