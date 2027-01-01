import { beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { DisabledMailer, type MailMessage } from "@/server/mail/mailer";
import { DAILY_LIMIT, drainOutbox, queueMails } from "@/server/mail/outbox";
import { makeUser, resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";

beforeEach(resetDb);
const soon = () => new Date(Date.now() + 1000);

it("sends each letter once", async () => {
  const mailer = new InMemoryMailer();
  const [a, b] = await Promise.all([makeUser(), makeUser()]);
  await queueMails([a, b].map((u) => ({ userId: u.id, subject: "S", text: "T" })), mailer);
  const counts = await Promise.all([drainOutbox(mailer, soon(), 0), drainOutbox(mailer, soon(), 0)]);
  expect(counts[0] + counts[1]).toBe(2);
  expect(mailer.sent.map((m) => m.to).sort()).toEqual([a.email, b.email].sort());
  expect(await drainOutbox(mailer, soon(), 0)).toBe(0);
});

it("stops at the daily limit and goes on the next day", async () => {
  const mailer = new InMemoryMailer();
  const u = await makeUser();
  const now = soon();
  await db.outboxMail.createMany({ data: Array.from({ length: DAILY_LIMIT - 1 }, () => ({ userId: u.id, subject: "old", text: "", sentAt: now })) });
  await queueMails([1, 2, 3].map(() => ({ userId: u.id, subject: "S", text: "T" })), mailer);
  expect(await drainOutbox(mailer, now, 0)).toBe(1);
  expect(await drainOutbox(mailer, now, 0)).toBe(0);
  expect(await drainOutbox(mailer, new Date(now.getTime() + 86_400_001), 0)).toBe(2);
});

it("tries a failed letter again later, up to five times", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const sent: MailMessage[] = [];
  const broken = { send: async (m: MailMessage) => { sent.push(m); throw new Error("down"); } };
  const u = await makeUser();
  await queueMails([{ userId: u.id, subject: "S", text: "T" }], broken);
  let now = soon();
  expect(await drainOutbox(broken, now, 0)).toBe(0);
  expect(await drainOutbox(broken, now, 0)).toBe(0);
  expect(sent).toHaveLength(1);
  for (let i = 0; i < 8; i++) await drainOutbox(broken, (now = new Date(now.getTime() + 3 * 3600_000)), 0);
  expect(sent).toHaveLength(5);
  vi.restoreAllMocks();
});

it("keeps nothing while mail is switched off", async () => {
  const u = await makeUser();
  expect(await queueMails([{ userId: u.id, subject: "S", text: "T" }], new DisabledMailer())).toBe(0);
  expect(await db.outboxMail.count()).toBe(0);
});
