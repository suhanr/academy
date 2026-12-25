import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { randomToken, sha256 } from "@/lib/tokens";
import { logUnexpected } from "@/server/log";
import { mailEnabled, type Mailer } from "@/server/mail/mailer";
import { recordSecurityEvent } from "@/server/security/events";
import { describeUserAgent, type SessionUser } from "./session";

/** Browsers remembered per account; the one unused for longest is forgotten first. */
export const MAX_KNOWN_DEVICES = 10;
const DEVICE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type SignInMeta = { ip: string; userAgent?: string; deviceToken?: string };

function newDeviceMail(user: SessionUser, device: string, ip: string, at: Date) {
  const link = `${env.APP_URL}/forgot-password`;
  return {
    to: user.email,
    subject: "New sign-in to your account / আপনার অ্যাকাউন্টে নতুন লগইন",
    text:
      `প্রিয় ${user.name},\n\n` +
      `নতুন একটি ডিভাইস থেকে আপনার অ্যাকাউন্টে লগইন হয়েছে।\n\n` +
      `ডিভাইস: ${device || "অজানা"}\nসময়: ${formatDateTime(at, "bn")} (বাংলাদেশ সময়)\nআইপি: ${ip}\n\n` +
      `আপনি হলে কিছু করতে হবে না। আপনি না হলে এখনই পাসওয়ার্ড বদলান: ${link}\n\n` +
      `---\n\n` +
      `Your account was signed in to from a new device.\n\n` +
      `Device: ${device || "unknown"}\nTime: ${formatDateTime(at, "en")} (Bangladesh time)\nIP: ${ip}\n\n` +
      `If this was you, there is nothing to do. If not, reset your password now: ${link}\n`,
  };
}

/**
 * Called at every finished sign-in. Remembers the browser and returns the token to keep in its
 * cookie. A browser the account never used before is written to the security log and, when mail is
 * on, told to the owner of the account; the very first one is only remembered.
 */
export async function rememberDevice(user: SessionUser, meta: SignInMeta, mailer: Mailer, now: Date): Promise<string> {
  // One browser keeps one token for every account used on it; anything that is not ours is replaced.
  const token = meta.deviceToken && DEVICE_TOKEN.test(meta.deviceToken) ? meta.deviceToken : randomToken();
  const tokenHash = sha256(token);
  const device = describeUserAgent(meta.userAgent ?? null);

  const isNew = await db.$transaction(async (tx) => {
    // Two sign-ins at once must not both count as "the first ever".
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`device:${user.id}`}))`;
    const { count } = await tx.knownDevice.updateMany({ where: { userId: user.id, tokenHash }, data: { lastSeenAt: now, label: device } });
    if (count > 0) return false;
    const known = await tx.knownDevice.findMany({
      where: { userId: user.id },
      orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    const forgotten = known.slice(MAX_KNOWN_DEVICES - 1).map((d) => d.id);
    if (forgotten.length > 0) await tx.knownDevice.deleteMany({ where: { id: { in: forgotten } } });
    await tx.knownDevice.create({ data: { userId: user.id, tokenHash, label: device, createdAt: now, lastSeenAt: now } });
    return known.length > 0;
  });

  if (isNew) {
    await recordSecurityEvent({ kind: user.role === "ADMIN" ? "ADMIN_LOGIN" : "NEW_DEVICE", userId: user.id, ip: meta.ip, meta: { device } });
    // Not awaited: a slow or broken mail server must never hold up a sign-in.
    if (mailEnabled(mailer)) void mailer.send(newDeviceMail(user, device, meta.ip, now)).catch((e) => logUnexpected("newDevice mail", e));
  }
  return token;
}
