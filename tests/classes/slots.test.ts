import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { weeklyTime } from "@/lib/schedule";
import { LIVE_COURSE, STAGES } from "@/content/live-course";
import { createLiveCourse, editOutline, getLiveCourse, hasOldOutline, placeSyllabus } from "@/server/classes/course";
import { relayCourse } from "@/server/classes/routine";
import { addMeeting, deleteSlot, listOpenSlots, listSlots, moveMeeting, postponeFrom, setAttendance, setCancelled, updateSlot } from "@/server/classes/slots";
import { makeUser, resetDb } from "../helpers/db";
import { liveSetup, meetingsOf, NOW, slotInput, WEEKLY } from "./helpers";

beforeEach(resetDb);
const day = (d: Date) => d.toISOString().slice(0, 16);

describe("the routine of a slot", () => {
  it("lays all 14 modules over the weekly times, two a week", async () => {
    const { slotId } = await liveSetup();
    const m = await meetingsOf(slotId);
    expect(m).toHaveLength(14);
    expect(m.slice(0, 3).map((x) => day(x.startsAt))).toEqual(["2027-01-02T15:00", "2027-01-05T15:00", "2027-01-09T15:00"]);
    expect(day(m[13].startsAt)).toBe("2027-02-16T15:00");
    expect(m[0].lesson?.title).toBe("এআই কীভাবে ভাবে");
    expect(m[13].lesson?.title).toBe("নিজের প্রজেক্ট, শুরু থেকে শেষ");
  });

  it("changes only what is still to come when the weekly times change", async () => {
    const { slotId, admin } = await liveSetup();
    const before = await meetingsOf(slotId);
    // After the third class: now Sundays at 8 PM only.
    const later = new Date("2027-01-10T06:00:00Z");
    await updateSlot(slotId, slotInput({ weekly: [weeklyTime(0, 20, 0)], durationMin: 90 }), admin.id, later);
    const after = await meetingsOf(slotId);
    expect(after.slice(0, 3)).toMatchObject(before.slice(0, 3).map(({ id, startsAt, durationMin }) => ({ id, startsAt, durationMin })));
    expect(after).toHaveLength(14);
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
    expect(day(after[13].startsAt)).toBe("2027-02-20T15:00");
  });

  it("cancels a class and brings it back; an extra class stays out of the outline's way", async () => {
    const { slotId, admin } = await liveSetup();
    const [, second] = await meetingsOf(slotId);
    expect((await setCancelled(second.id, true, admin.id)).to).toBeNull();
    await addMeeting(slotId, { title: "প্রশ্নোত্তর", startsAt: new Date("2027-01-07T15:00:00Z"), durationMin: 30 }, admin.id);
    const [slot] = await listSlots((await db.batch.findUniqueOrThrow({ where: { id: slotId } })).courseId, { now: NOW });
    expect(slot.classes).toBe(14);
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
    expect(m).toHaveLength(15);
    expect(m.slice(0, 6).map((x) => x.lesson?.title)).toEqual([...modules[0].lessons.map((l) => l.title), "বাড়তি বিষয়", modules[1].lessons[0].title, modules[1].lessons[1].title]);
    expect(m.map((x) => x.startsAt.getTime())).toEqual([...m.map((x) => x.startsAt.getTime())].sort((a, b) => a - b));
  });

  it("keeps a class that was held when its topic is deleted, under its old name", async () => {
    const { slotId, courseId, admin } = await liveSetup();
    const before = await meetingsOf(slotId);
    const later = new Date("2027-01-03T06:00:00Z");
    await editOutline(courseId, { do: "dropTopic", id: before[0].lessonId! }, admin.id, later);
    await editOutline(courseId, { do: "dropTopic", id: before[1].lessonId! }, admin.id, later);
    const after = await meetingsOf(slotId);
    expect(after).toHaveLength(13);
    expect(after[0]).toMatchObject({ id: before[0].id, lessonId: null, title: "এআই কীভাবে ভাবে", startsAt: before[0].startsAt });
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

describe("putting in the fourteen modules", () => {
  /** A course from before: 8 modules of two classes, without keys. */
  async function oldCourse() {
    const made = await liveSetup();
    await db.classMeeting.deleteMany({ where: { batchId: made.slotId } });
    await db.module.deleteMany({ where: { courseId: made.courseId } });
    for (let i = 0; i < 8; i++) await db.module.create({ data: { courseId: made.courseId, title: `পুরোনো ${i}`, position: i, lessons: { create: [0, 1].map((k) => ({ title: `বিষয় ${i * 2 + k + 1}`, description: "", position: k })) } } });
    await db.course.update({ where: { id: made.courseId }, data: { title: "পুরোনো নাম", priceBdt: 4200, instructorName: "রিনা" } });
    await db.$transaction((tx) => relayCourse(tx, made.courseId, NOW));
    return made;
  }

  it("keeps fee, teacher, dates, files and homework", async () => {
    const { courseId, slotId, admin } = await oldCourse();
    const before = await meetingsOf(slotId);
    expect(before).toHaveLength(16);
    const extra = before[15].lessonId!;
    await db.lessonFile.create({ data: { lessonId: extra, title: "নোট", fileName: "note.pdf", mimeType: "application/pdf", sizeBytes: 10, position: 0 } });
    await db.assignment.create({ data: { courseId, lessonId: extra, title: "কাজ", instructions: "লিখুন" } });
    expect(hasOldOutline((await getLiveCourse())!)).toBe(true);
    await placeSyllabus(courseId, admin.id, NOW);

    const course = (await getLiveCourse())!;
    expect(hasOldOutline(course)).toBe(false);
    expect(course).toMatchObject({ title: LIVE_COURSE.title, priceBdt: 4200, instructorName: "রিনা", status: "PUBLISHED", classCount: 14 });
    expect(course.modules.map((m) => m.topics.map((x) => x.key))).toEqual(STAGES.map((s) => s.modules.map((m) => m.key)));
    const after = await meetingsOf(slotId);
    expect(after.map((m) => [m.id, m.startsAt])).toEqual(before.slice(0, 14).map((m) => [m.id, m.startsAt]));
    expect(after.map((m) => m.lesson?.title)).toEqual(STAGES.flatMap((s) => s.modules.map((m) => m.title)));
    const last = after[13].lessonId!;
    expect([await db.lessonFile.count({ where: { lessonId: last } }), await db.assignment.count({ where: { lessonId: last } })]).toEqual([1, 1]);
  });

  it("adds what a shorter outline lacks, and refuses once students have had a class", async () => {
    const { courseId, slotId, admin } = await liveSetup();
    await db.classMeeting.deleteMany({ where: { batchId: slotId } });
    await db.module.deleteMany({ where: { courseId } });
    await db.module.create({ data: { courseId, title: "একটা", position: 0, lessons: { create: { title: "একটা বিষয়", position: 0 } } } });
    await placeSyllabus(courseId, admin.id, NOW);
    expect(await meetingsOf(slotId)).toHaveLength(14);
    const later = new Date("2027-01-04T06:00:00Z");
    // A class nobody sat in does not stand in the way.
    await placeSyllabus(courseId, admin.id, later);
    const student = await makeUser();
    await db.enrollment.create({ data: { userId: student.id, courseId, batchId: slotId, source: "ADMIN" } });
    await expect(placeSyllabus(courseId, admin.id, later)).rejects.toMatchObject({ code: "BEGUN" });
    await expect(placeSyllabus("nope", admin.id, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("has something to show for every module, and a source for every figure", () => {
    const all = STAGES.flatMap((s) => s.modules);
    expect(all).toHaveLength(14);
    expect(new Set(all.map((m) => m.key)).size).toBe(14);
    for (const m of all) {
      expect(m.doing.length, m.key).toBeGreaterThan(1);
      if (m.fact) expect(m.fact.href, m.key).toMatch(/^https:/);
      for (const b of m.fact?.bars ?? []) expect(b.value, m.key).toBeLessThanOrEqual(m.fact!.max);
    }
    expect(JSON.stringify(LIVE_COURSE)).not.toMatch(/কমন ?সেন্স/);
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
