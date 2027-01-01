import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { weeklyTime } from "@/lib/schedule";
import { createLiveCourse, editOutline } from "@/server/classes/course";
import { addMeeting, deleteSlot, listOpenSlots, listSlots, moveMeeting, postponeFrom, setAttendance, setCancelled, updateSlot } from "@/server/classes/slots";
import { makeUser, resetDb } from "../helpers/db";
import { liveSetup, meetingsOf, NOW, slotInput, WEEKLY } from "./helpers";

beforeEach(resetDb);
const day = (d: Date) => d.toISOString().slice(0, 16);

describe("the routine of a slot", () => {
  it("lays all 16 topics over the weekly times, two a week", async () => {
    const { slotId } = await liveSetup();
    const m = await meetingsOf(slotId);
    expect(m).toHaveLength(16);
    expect(m.slice(0, 3).map((x) => day(x.startsAt))).toEqual(["2027-01-02T15:00", "2027-01-05T15:00", "2027-01-09T15:00"]);
    expect(day(m[15].startsAt)).toBe("2027-02-23T15:00");
    expect(m[0].lesson?.title).toBe("এআই আসলে কী, আর কী না");
    expect(m[15].lesson?.title).toBe("শেষ প্রজেক্ট দেখানো");
  });

  it("changes only what is still to come when the weekly times change", async () => {
    const { slotId, admin } = await liveSetup();
    const before = await meetingsOf(slotId);
    // After the third class: now Sundays at 8 PM only.
    const later = new Date("2027-01-10T06:00:00Z");
    await updateSlot(slotId, slotInput({ weekly: [weeklyTime(0, 20, 0)], durationMin: 90 }), admin.id, later);
    const after = await meetingsOf(slotId);
    expect(after.slice(0, 3)).toMatchObject(before.slice(0, 3).map(({ id, startsAt, durationMin }) => ({ id, startsAt, durationMin })));
    expect(after).toHaveLength(16);
    expect(after.slice(3, 5).map((x) => [day(x.startsAt), x.durationMin])).toEqual([["2027-01-10T14:00", 90], ["2027-01-17T14:00", 90]]);
    expect(after.map((x) => x.lessonId)).toEqual(before.map((x) => x.lessonId));
  });

  it("leaves moved dates alone when only the name, seats or link change", async () => {
    const { slotId, admin } = await liveSetup();
    const [first] = await meetingsOf(slotId);
    const to = new Date("2027-01-03T15:00:00Z");
    await moveMeeting(first.id, { startsAt: to, durationMin: 45 }, admin.id);
    expect((await updateSlot(slotId, slotInput({ name: "নতুন নাম", seats: 30 }), admin.id, NOW)).retimed).toBe(false);
    expect((await meetingsOf(slotId))[0]).toMatchObject({ id: first.id, startsAt: to, durationMin: 45 });
  });

  it("pushes a class and everything after it one class date on", async () => {
    const { slotId, admin } = await liveSetup();
    const before = await meetingsOf(slotId);
    const change = await postponeFrom(before[1].id, admin.id);
    expect(change).toMatchObject({ from: before[1].startsAt, to: before[2].startsAt });
    const after = await meetingsOf(slotId);
    expect(after.map((m) => m.lessonId)).toEqual(before.map((m) => m.lessonId));
    expect(after[0].startsAt).toEqual(before[0].startsAt);
    expect(after[1].startsAt).toEqual(before[2].startsAt);
    expect(day(after[15].startsAt)).toBe("2027-02-27T15:00");
  });

  it("cancels a class and brings it back; an extra class stays out of the outline's way", async () => {
    const { slotId, admin } = await liveSetup();
    const [, second] = await meetingsOf(slotId);
    expect((await setCancelled(second.id, true, admin.id)).to).toBeNull();
    await addMeeting(slotId, { title: "প্রশ্নোত্তর", startsAt: new Date("2027-01-07T15:00:00Z"), durationMin: 30 }, admin.id);
    const [slot] = await listSlots((await db.batch.findUniqueOrThrow({ where: { id: slotId } })).courseId, { now: NOW });
    expect(slot.classes).toBe(16);
    await setCancelled(second.id, false, admin.id);
    expect((await meetingsOf(slotId)).filter((m) => m.cancelled)).toEqual([]);
  });
});

describe("the outline", () => {
  it("gives a new topic a class, and a topic that moved the date of its new place", async () => {
    const { slotId, courseId, admin } = await liveSetup();
    const modules = await db.module.findMany({ where: { courseId }, orderBy: { position: "asc" }, include: { lessons: { orderBy: { position: "asc" } } } });
    await editOutline(courseId, { do: "addTopic", id: modules[0].id, title: "বাড়তি বিষয়" }, admin.id, NOW);
    await editOutline(courseId, { do: "moveTopic", id: modules[1].lessons[0].id, by: -1 }, admin.id, NOW);
    const m = await meetingsOf(slotId);
    expect(m).toHaveLength(17);
    expect(m.slice(0, 5).map((x) => x.lesson?.title)).toEqual([modules[0].lessons[0].title, modules[0].lessons[1].title, "বাড়তি বিষয়", modules[1].lessons[0].title, modules[1].lessons[1].title]);
    expect(m.map((x) => x.startsAt.getTime())).toEqual([...m.map((x) => x.startsAt.getTime())].sort((a, b) => a - b));
  });

  it("keeps a class that was held when its topic is deleted, under its old name", async () => {
    const { slotId, courseId, admin } = await liveSetup();
    const before = await meetingsOf(slotId);
    const later = new Date("2027-01-03T06:00:00Z");
    await editOutline(courseId, { do: "dropTopic", id: before[0].lessonId! }, admin.id, later);
    await editOutline(courseId, { do: "dropTopic", id: before[1].lessonId! }, admin.id, later);
    const after = await meetingsOf(slotId);
    expect(after).toHaveLength(15);
    expect(after[0]).toMatchObject({ id: before[0].id, lessonId: null, title: "এআই আসলে কী, আর কী না", startsAt: before[0].startsAt });
    expect(after[1]).toMatchObject({ lessonId: before[2].lessonId, startsAt: before[1].startsAt });
  });

  it("is made once, however often the button is pressed, and refuses what it does not know", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const ids = await Promise.all([createLiveCourse(admin.id), createLiveCourse(admin.id)]);
    expect(ids[0]).toBe(ids[1]);
    await expect(editOutline(ids[0], { do: "dropTopic", id: "nope" }, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(editOutline(ids[0], { do: "addModule", title: " " }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("slots", () => {
  it("refuses a slot without days, with a link that is not https, or with no seats", async () => {
    const { slotId, admin } = await liveSetup();
    for (const bad of [{ weekly: [] }, { meetingUrl: "http://meet.google.com/x" }, { meetingUrl: "abc" }, { seats: 0 }, { name: " " }]) {
      await expect(updateSlot(slotId, slotInput(bad), admin.id, NOW), JSON.stringify(bad)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
  });

  it("shows visitors open slots only, never the Meet link", async () => {
    const { courseId, slotId, admin } = await liveSetup();
    const open = await listOpenSlots(courseId, NOW);
    expect(open).toMatchObject([{ id: slotId, seatsLeft: 2, weekly: WEEKLY }]);
    expect(JSON.stringify(open)).not.toContain("meet.google.com");
    await updateSlot(slotId, slotInput({ open: false }), admin.id, NOW);
    expect(await listOpenSlots(courseId, NOW)).toEqual([]);
    await updateSlot(slotId, slotInput(), admin.id, NOW);
    expect(await listOpenSlots(courseId, new Date("2027-06-01"))).toEqual([]);
  });

  it("can be deleted only while nobody has asked for it", async () => {
    const { courseId, slotId, admin } = await liveSetup();
    const student = await makeUser();
    const e = await db.enrollment.create({ data: { userId: student.id, courseId, batchId: slotId, source: "ADMIN" } });
    await expect(deleteSlot(slotId, admin.id)).rejects.toMatchObject({ code: "HAS_STUDENTS" });
    await db.enrollment.delete({ where: { id: e.id } });
    await deleteSlot(slotId, admin.id);
    expect(await db.classMeeting.count()).toBe(0);
  });

  it("writes the roll for students of the slot only", async () => {
    const { courseId, slotId, admin } = await liveSetup();
    const [a, b, stranger] = await Promise.all([makeUser(), makeUser(), makeUser()]);
    for (const u of [a, b]) await db.enrollment.create({ data: { userId: u.id, courseId, batchId: slotId, source: "ADMIN" } });
    const [m] = await meetingsOf(slotId);
    await setAttendance(m.id, [a.id, stranger.id], admin.id);
    expect((await db.attendance.findMany()).map((x) => x.userId)).toEqual([a.id]);
    await setAttendance(m.id, [b.id], admin.id);
    expect((await db.attendance.findMany()).map((x) => x.userId)).toEqual([b.id]);
  });
});
