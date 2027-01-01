import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { placeOrder } from "@/server/classes/admission";
import { createSlot, setCancelled } from "@/server/classes/slots";
import { getClass, getPortal, joinClass } from "@/server/classes/student";
import { markOrderPaid } from "@/server/payments/orders";
import { createAssignment, listAssignmentsForStudent, submitAssignment } from "@/server/portal/assignments";
import { createNotice, listNoticesForStudent } from "@/server/portal/notices";
import { makeUser, resetDb } from "../helpers/db";
import { liveSetup, meetingsOf, NOW, slotInput } from "./helpers";

beforeEach(resetDb);
const at = (iso: string) => new Date(iso);

async function seated(over = {}) {
  const s = await liveSetup(over);
  const student = await makeUser();
  const order = await placeOrder(student.id, s.slotId, undefined, NOW);
  await markOrderPaid(order.id, s.admin.id);
  await db.enrollment.updateMany({ data: { createdAt: NOW } });
  return { ...s, student, meetings: await meetingsOf(s.slotId) };
}

describe("the student portal", () => {
  it("shows a waiting student the order and no class", async () => {
    const { slotId } = await liveSetup();
    const u = await makeUser();
    await placeOrder(u.id, slotId, undefined, NOW);
    expect(await getPortal(u.id, NOW)).toMatchObject({ slot: null, meetings: [], next: null, order: { amountBdt: 3500, slotName: "রাতের ব্যাচ", first: at("2027-01-02T15:00:00Z") } });
  });

  it("knows the next class, skips a cancelled one, and counts attendance from the day the student joined", async () => {
    const { student, meetings, admin } = await seated();
    expect((await getPortal(student.id, NOW)).next).toMatchObject({ id: meetings[0].id, number: 1, phase: "coming" });
    await setCancelled(meetings[0].id, true, admin.id);
    expect((await getPortal(student.id, NOW)).next?.id).toBe(meetings[1].id);
    await setCancelled(meetings[0].id, false, admin.id);
    await db.enrollment.updateMany({ data: { createdAt: at("2027-01-04T00:00:00Z") } });
    expect((await getPortal(student.id, at("2027-01-06T00:00:00Z"))).attendance).toEqual({ present: 0, held: 1 });
  });

  it("never carries the Meet link", async () => {
    const { student, meetings } = await seated();
    const now = at("2027-01-02T15:05:00Z");
    expect(JSON.stringify([await getPortal(student.id, now), await getClass(student.id, meetings[0].id, now)])).not.toContain("meet.google.com");
  });

  it("opens only classes of the student's own slot", async () => {
    const { student, courseId, admin } = await seated();
    const other = await createSlot(courseId, slotInput(), admin.id, NOW);
    expect(await getClass(student.id, (await meetingsOf(other))[0].id, NOW)).toBeNull();
  });
});

describe("the door of a class", () => {
  it("opens 15 minutes before and closes 30 minutes after the end; going in is being there", async () => {
    const { student, meetings } = await seated();
    const join = (iso: string) => joinClass(student, meetings[0].id, at(iso));
    expect(await join("2027-01-02T14:44:59Z")).toEqual({ refused: "early" });
    expect(await db.attendance.count()).toBe(0);
    expect(await join("2027-01-02T14:45:00Z")).toEqual({ url: "https://meet.google.com/abc-defg-hij" });
    expect(await join("2027-01-02T16:30:00Z")).toHaveProperty("url");
    expect(await join("2027-01-02T16:30:01Z")).toEqual({ refused: "over" });
    expect(await db.attendance.count()).toBe(1);
  });

  it("stays shut for strangers, unpaid students and cancelled classes; the owner always gets in, uncounted", async () => {
    const { slotId, meetings, admin, student } = await seated();
    const during = at("2027-01-02T15:10:00Z");
    const unpaid = await makeUser();
    await placeOrder(unpaid.id, slotId, undefined, NOW);
    await expect(joinClass(unpaid, meetings[0].id, during)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await joinClass(admin, meetings[0].id, NOW)).toHaveProperty("url");
    await setCancelled(meetings[0].id, true, admin.id);
    expect(await joinClass(student, meetings[0].id, during)).toEqual({ refused: "cancelled" });
    expect(await db.attendance.count()).toBe(0);
  });

  it("says so when the slot has no link yet", async () => {
    const { student, meetings } = await seated({ meetingUrl: "" });
    expect(await joinClass(student, meetings[0].id, at("2027-01-02T15:00:00Z"))).toEqual({ refused: "noLink" });
  });
});

it("notices and homework reach their own slot only", async () => {
  const { student, slotId, courseId, admin, meetings } = await seated();
  const otherSlot = await createSlot(courseId, slotInput({ name: "অন্য" }), admin.id, NOW);
  const notice = { body: "", kind: "GENERAL" as const, courseId };
  await createNotice({ ...notice, title: "সবার", batchId: null }, admin.id);
  await createNotice({ ...notice, title: "আমার", batchId: slotId }, admin.id);
  await createNotice({ ...notice, title: "অন্যের", batchId: otherSlot }, admin.id);
  expect((await listNoticesForStudent(student.id)).map((n) => n.title).sort()).toEqual(["আমার", "সবার"].sort());

  const work = { instructions: "", maxScore: 10, dueAt: null };
  const mine = await createAssignment(courseId, { ...work, title: "আমার কাজ", batchId: slotId, lessonId: meetings[0].lessonId }, admin.id);
  const theirs = await createAssignment(courseId, { ...work, title: "অন্যের কাজ", batchId: otherSlot }, admin.id);
  expect((await listAssignmentsForStudent(student.id)).map((a) => a.id)).toEqual([mine]);
  expect((await getClass(student.id, meetings[0].id, NOW))?.tasks).toMatchObject([{ id: mine, status: "open" }]);
  await submitAssignment(student, mine, "উত্তর");
  await expect(submitAssignment(student, theirs, "উত্তর")).rejects.toMatchObject({ code: "NOT_FOUND" });
});
