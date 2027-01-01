import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { fill } from "@/lib/fill";
import { formatBdt, formatDateTime } from "@/lib/format";
import { getT } from "@/lib/i18n";
import { describeWeekly } from "@/lib/schedule";
import { SITE_NAMES } from "@/lib/site";
import { kickOutbox, queueMails } from "@/server/mail/outbox";
import { createNotice, type NoticeInput } from "@/server/portal/notices";
import { getPublicSite } from "@/server/site/mode";
import type { Change } from "./slots";

// What students hear from the live site: in their portal, and by email while email is switched on.
// The course is taught in Bangla, so these are Bangla whatever language the owner's admin is in.

const t = getT("bn");
const sign = (path: string) => `\n\n${new URL(path, env.APP_URL).href}\n\n${SITE_NAMES.live.bn}`;

/** Posts a notice and, on the live site, queues an email to everybody it is for. */
export async function postNotice(input: NoticeInput, actorId: string): Promise<void> {
  const noticeId = await createNotice(input, actorId);
  if ((await getPublicSite()) !== "live") return;
  const { title, body, courseId, batchId } = await db.notice.findUniqueOrThrow({ where: { id: noticeId }, select: { title: true, body: true, courseId: true, batchId: true } });
  const people = await db.user.findMany({
    where: { role: "STUDENT", enrollments: { some: batchId ? { batchId } : courseId ? { courseId } : {} } },
    select: { id: true },
  });
  await queueMails(people.map((p) => ({ userId: p.id, noticeId, subject: title, text: `${body || title}${sign("/portal/notices")}` })));
  kickOutbox();
}

/** Tells a slot that a class moved or does not take place. */
export async function announceChange(change: Change, actorId: string): Promise<void> {
  const batch = await db.batch.findUniqueOrThrow({ where: { id: change.batchId }, select: { courseId: true } });
  const at = (d: Date) => formatDateTime(d, "bn");
  await postNotice(
    {
      title: fill(t(change.to ? "class.auto.movedTitle" : "class.auto.cancelledTitle"), { title: change.title }).slice(0, 200),
      body: change.to ? fill(t("class.auto.movedBody"), { from: at(change.from), to: at(change.to) }) : fill(t("class.auto.cancelledBody"), { from: at(change.from) }),
      kind: "LIVE",
      courseId: batch.courseId,
      batchId: change.batchId,
    },
    actorId,
  );
}

async function admissionFacts(orderId: string) {
  return db.order.findUnique({
    where: { id: orderId },
    select: {
      userId: true, amountBdt: true, payMethod: true, gatewayRef: true,
      user: { select: { name: true, phone: true } },
      batch: { select: { name: true, weekly: true, meetings: { where: { cancelled: false, startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" }, take: 1, select: { startsAt: true } } } },
    },
  });
}

/** After the owner has confirmed the payment (or nothing was to pay). */
export async function mailAdmitted(orderId: string): Promise<void> {
  const o = await admissionFacts(orderId);
  if (!o?.batch) return;
  const first = o.batch.meetings[0];
  const text = [
    fill(t("class.mail.admittedBody"), { name: o.user.name, slot: o.batch.name, weekly: describeWeekly(o.batch.weekly, "bn") }),
    first ? fill(t("class.mail.firstClass"), { time: formatDateTime(first.startsAt, "bn") }) : "",
    t("class.mail.admittedHow"),
  ];
  await queueMails([{ userId: o.userId, subject: t("class.mail.admittedTitle"), text: text.filter(Boolean).join("\n\n") + sign("/portal") }]);
  kickOutbox();
}

export async function mailRejected(orderId: string): Promise<void> {
  const o = await admissionFacts(orderId);
  if (!o) return;
  await queueMails([{ userId: o.userId, subject: t("class.mail.rejectedTitle"), text: fill(t("class.mail.rejectedBody"), { name: o.user.name }) + sign("/portal") }]);
  kickOutbox();
}

/** The owner has to check every payment by hand, so each one is a letter to the admins. */
export async function mailPaymentToCheck(userId: string): Promise<void> {
  const order = await db.order.findFirst({ where: { userId, status: "PENDING", gatewayRef: { not: null }, batchId: { not: null } }, orderBy: { submittedAt: "desc" }, select: { id: true } });
  const o = order && (await admissionFacts(order.id));
  if (!o?.batch) return;
  const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  const method = o.payMethod === "nagad" ? t("class.pay.nagad") : t("class.pay.bkash");
  const text = fill(t("class.mail.checkBody"), { name: o.user.name, phone: o.user.phone ?? "", slot: o.batch.name, amount: formatBdt(o.amountBdt, "bn"), method, trx: o.gatewayRef ?? "" });
  await queueMails(admins.map((a) => ({ userId: a.id, subject: fill(t("class.mail.checkTitle"), { name: o.user.name }), text: text + sign("/admin/admissions") })));
  kickOutbox();
}
