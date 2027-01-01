import { db } from "@/lib/db";
import { logUnexpected } from "@/server/log";
import { getMailer, mailEnabled, type Mailer } from "./mailer";

// Mail that does not have to be there this second (notices, confirmations). It waits in the database
// and goes out one by one, so a slow or broken mail server never holds up what the owner is doing.

/** The free plan of the mail service allows 100 mails a day; the rest is kept for password resets. */
export const DAILY_LIMIT = 90;
const MAX_TRIES = 5;
const ROUND = 20;
const DAY_MS = 86_400_000;

export type Letter = { userId: string; subject: string; text: string; noticeId?: string };

/** Does nothing while mail is switched off: old news should not go out the day it is switched on. */
export async function queueMails(letters: Letter[], mailer: Mailer = getMailer()): Promise<number> {
  if (letters.length === 0 || !mailEnabled(mailer)) return 0;
  await db.outboxMail.createMany({ data: letters });
  return letters.length;
}

/** Sends what is due, as far as today's limit allows. Returns how many went out. */
export async function drainOutbox(mailer: Mailer = getMailer(), now: Date = new Date(), pauseMs = 600): Promise<number> {
  if (!mailEnabled(mailer)) return 0;
  const today = await db.outboxMail.count({ where: { sentAt: { gt: new Date(now.getTime() - DAY_MS) } } });
  const due = await db.outboxMail.findMany({
    where: { sentAt: null, tries: { lt: MAX_TRIES }, nextTryAt: { lte: now } },
    // A confirmation for one person goes before the notices.
    orderBy: [{ noticeId: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }, { id: "asc" }],
    take: Math.max(0, Math.min(ROUND, DAILY_LIMIT - today)),
    select: { id: true, tries: true, subject: true, text: true, user: { select: { email: true } } },
  });
  let sent = 0;
  for (const m of due) {
    // Taking the letter counts as a try, so two processes never send it twice and a crash cannot loop.
    const mine = await db.outboxMail.updateMany({ where: { id: m.id, sentAt: null, tries: m.tries }, data: { tries: m.tries + 1, nextTryAt: new Date(now.getTime() + 5 * 60_000 * 2 ** m.tries) } });
    if (mine.count !== 1) continue;
    try {
      await mailer.send({ to: m.user.email, subject: m.subject, text: m.text });
      await db.outboxMail.update({ where: { id: m.id }, data: { sentAt: now } });
      sent += 1;
    } catch (e) {
      logUnexpected("outbox.send", e);
    }
    if (pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs));
  }
  return sent;
}

let running = false;
/** Sends in the background, one round at a time. Never throws. */
export function kickOutbox(): void {
  if (running) return;
  running = true;
  void drainOutbox()
    .catch((e) => logUnexpected("outbox.drain", e))
    .finally(() => {
      running = false;
    });
}

let started = false;
/** The loop of the web process (idempotent). */
export function startOutboxWorker(): void {
  if (started) return;
  started = true;
  setInterval(kickOutbox, 60_000).unref();
}
