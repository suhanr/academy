import { db } from "@/lib/db";
import { weeklyTime } from "@/lib/schedule";
import { createLiveCourse, setLivePublished } from "@/server/classes/course";
import { createSlot, type SlotInput } from "@/server/classes/slots";
import { makeUser } from "../helpers/db";

/** A Friday at noon in Dhaka; the slots of these tests meet on Saturday and Tuesday at 9 PM. */
export const NOW = new Date("2027-01-01T06:00:00Z");
export const WEEKLY = [weeklyTime(2, 21, 0), weeklyTime(6, 21, 0)];
export const slotInput = (over: Partial<SlotInput> = {}): SlotInput => ({
  name: "রাতের ব্যাচ", weekly: WEEKLY, startsOn: new Date("2027-01-02"), durationMin: 60, seats: 2, meetingUrl: "https://meet.google.com/abc-defg-hij", open: true, ...over,
});

export async function liveSetup(over: Partial<SlotInput> = {}) {
  const admin = await makeUser({ role: "ADMIN" });
  const courseId = await createLiveCourse(admin.id);
  await setLivePublished(courseId, true, admin.id);
  const slotId = await createSlot(courseId, slotInput(over), admin.id, NOW);
  return { admin, courseId, slotId };
}

export const meetingsOf = (batchId: string) => db.classMeeting.findMany({ where: { batchId }, orderBy: [{ startsAt: "asc" }, { id: "asc" }], include: { lesson: { select: { title: true } } } });
