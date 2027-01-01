import { beforeEach, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getSetup, listComingMeetings, listLearners } from "@/server/classes/admin";
import { placeOrder, submitPayment } from "@/server/classes/admission";
import { setCancelled } from "@/server/classes/slots";
import { markOrderPaid } from "@/server/payments/orders";
import { countPendingSubmissions, createAssignment, listAssignmentsForAdmin, listSubmissions, submitAssignment } from "@/server/portal/assignments";
import { createNotice, listNoticesForAdmin } from "@/server/portal/notices";
import { getPayTo, savePayTo } from "@/server/settings/pay-to";
import { makeUser, resetDb } from "../helpers/db";
import { liveSetup, meetingsOf, NOW } from "./helpers";

beforeEach(resetDb);

async function seat(slotId: string, adminId: string, user: { name?: string; email?: string } = {}) {
  const u = await makeUser(user);
  const order = await placeOrder(u.id, slotId, undefined, NOW);
  await markOrderPaid(order.id, adminId);
  return u;
}

it("ticks the steps of the first set-up as they are done", async () => {
  expect(await getSetup()).toEqual({ course: false, slot: false, link: false, pay: false, publish: false, switch: false });
  const { admin, slotId } = await liveSetup({ meetingUrl: "" });
  expect(await getSetup()).toEqual({ course: true, slot: true, link: false, pay: false, publish: true, switch: false });
  await db.batch.update({ where: { id: slotId }, data: { meetingUrl: "https://meet.google.com/abc-defg-hij" } });
  const none = { bkash: "", nagad: "", rocket: "", bank: "" };
  for (const one of [{ bkash: "01711111111" }, { rocket: "017111111112" }, { bank: "Bank: Example\nA/C: 1112223334" }]) {
    await savePayTo({ ...none, ...one }, admin.id);
    expect(await getPayTo()).toEqual({ ...none, ...one });
    expect(await getSetup()).toMatchObject({ link: true, pay: true });
  }
  await savePayTo(none, admin.id);
  expect((await getSetup()).pay).toBe(false);
});

it("lists what comes next, keeps the class that is on and leaves out a cancelled one", async () => {
  const { admin, courseId, slotId } = await liveSetup();
  const meetings = await meetingsOf(slotId);
  await setCancelled(meetings[1].id, true, admin.id);
  const during = new Date(meetings[0].startsAt.getTime() + 10 * 60_000);
  expect((await listComingMeetings(courseId, 2, during)).map((m) => m.id)).toEqual([meetings[0].id, meetings[2].id]);
  const after = new Date(meetings[0].startsAt.getTime() + 61 * 60_000);
  expect((await listComingMeetings(courseId, 1, after))[0]).toMatchObject({ id: meetings[2].id, number: 3, hasLink: true });
});

it("finds a learner by name or phone, typed in either numerals", async () => {
  const { admin, courseId, slotId } = await liveSetup();
  const a = await seat(slotId, admin.id, { name: "রাহেলা খাতুন" });
  await seat(slotId, admin.id, { name: "করিম" });
  await db.user.update({ where: { id: a.id }, data: { phone: "01712345678" } });
  expect((await listLearners(courseId, {}, NOW)).total).toBe(2);
  for (const q of ["রাহেলা", "0171234", "০১৭১২৩৪"]) expect((await listLearners(courseId, { q }, NOW)).rows.map((r) => r.id)).toEqual([a.id]);
});

it("keeps the notices and homework of the two sites apart", async () => {
  const { admin, courseId, slotId } = await liveSetup();
  const u = await seat(slotId, admin.id);
  await createNotice({ title: "লাইভ", body: "ক", kind: "GENERAL", courseId, batchId: slotId }, admin.id);
  const id = await createAssignment(courseId, { title: "কাজ", instructions: "", maxScore: 100, dueAt: null, lessonId: null, batchId: null }, admin.id);
  await submitAssignment({ id: u.id, role: "STUDENT" }, id, "উত্তর");
  expect([(await listNoticesForAdmin("LIVE")).length, (await listNoticesForAdmin()).length]).toEqual([1, 0]);
  expect([(await listAssignmentsForAdmin("LIVE")).length, (await listAssignmentsForAdmin()).length]).toEqual([1, 0]);
  expect([(await listSubmissions("SUBMITTED", 10, "LIVE")).length, (await listSubmissions("SUBMITTED")).length]).toEqual([1, 0]);
  expect([await countPendingSubmissions("LIVE"), await countPendingSubmissions()]).toEqual([1, 0]);
});

it("a payment to check does not make somebody a learner", async () => {
  const { courseId, slotId } = await liveSetup();
  const u = await makeUser();
  await placeOrder(u.id, slotId, undefined, NOW);
  await submitPayment(u.id, { method: "bkash", from: "01712345678", trx: "AB12CD34EF" }, NOW);
  expect((await listLearners(courseId, {}, NOW)).total).toBe(0);
});
