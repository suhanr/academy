import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  bookLiveSession,
  cancelBooking,
  cancelLiveSession,
  createLiveSession,
  listLiveSessionsForStudent,
} from "@/server/learning/live";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

const HOUR = 3_600_000;
let admin: { id: string };
let courseId: string;

function viewer(u: { id: string }) {
  return { id: u.id, role: "STUDENT" as const };
}

async function student(enrolled = true) {
  const u = await makeUser();
  if (enrolled) await db.enrollment.create({ data: { userId: u.id, courseId, source: "ADMIN" } });
  return u;
}

async function session(over: Partial<{ capacity: number; startsAt: Date }> = {}) {
  return createLiveSession(
    courseId,
    {
      title: "Q&A",
      startsAt: over.startsAt ?? new Date(Date.now() + 48 * HOUR),
      durationMin: 60,
      capacity: over.capacity ?? 2,
      meetingUrl: "https://meet.example.com/abc",
    },
    admin.id,
  );
}

beforeEach(async () => {
  await resetDb();
  admin = await makeUser({ role: "ADMIN" });
  courseId = (await makeCourse({ status: "PUBLISHED" })).id;
});

describe("live sessions", () => {
  it("only accepts https meeting links and sane sizes", async () => {
    const base = { title: "x", startsAt: new Date(Date.now() + HOUR), durationMin: 60, capacity: 5 };
    await expect(createLiveSession(courseId, { ...base, meetingUrl: "http://insecure.example.com" }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(createLiveSession(courseId, { ...base, meetingUrl: "javascript:alert(1)" }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(createLiveSession(courseId, { ...base, capacity: 0, meetingUrl: "https://a.example.com" }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(createLiveSession("nope", { ...base, meetingUrl: "https://a.example.com" }, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("books for enrolled students only, once, within capacity", async () => {
    const id = await session({ capacity: 2 });
    const [a, b, c, outsider] = [await student(), await student(), await student(), await student(false)];
    await bookLiveSession(viewer(a), id);
    await expect(bookLiveSession(viewer(a), id)).rejects.toMatchObject({ code: "ALREADY_BOOKED" });
    await bookLiveSession(viewer(b), id);
    await expect(bookLiveSession(viewer(c), id)).rejects.toMatchObject({ code: "SESSION_FULL" });
    await expect(bookLiveSession(viewer(outsider), id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.liveBooking.count()).toBe(2);
  });

  it("never overbooks under concurrent requests", async () => {
    const id = await session({ capacity: 3 });
    const users = await Promise.all(Array.from({ length: 8 }, () => student()));
    const results = await Promise.allSettled(users.map((u) => bookLiveSession(viewer(u), id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(await db.liveBooking.count()).toBe(3);
  });

  it("gives a late student a seat and the link while the class runs", async () => {
    const start = new Date(Date.now() + 2 * HOUR);
    const id = await session({ startsAt: start });
    const s = await student();
    const running = new Date(start.getTime() + 5 * 60_000);
    await bookLiveSession(viewer(s), id, running);
    expect((await listLiveSessionsForStudent(s.id, running))[0]).toMatchObject({ booked: true, joinUrl: "https://meet.example.com/abc" });
  });

  it("refuses finished or cancelled sessions", async () => {
    const past = await session({ startsAt: new Date(Date.now() - HOUR - 1000) });
    const s = await student();
    await expect(bookLiveSession(viewer(s), past)).rejects.toMatchObject({ code: "SESSION_CLOSED" });
    const future = await session();
    await cancelLiveSession(future, admin.id);
    await expect(bookLiveSession(viewer(s), future)).rejects.toMatchObject({ code: "SESSION_CLOSED" });
  });

  it("reveals the link only to booked students inside the join window", async () => {
    const start = new Date(Date.now() + 2 * HOUR);
    const id = await session({ startsAt: start });
    const s = await student();
    const other = await student();
    await bookLiveSession(viewer(s), id);
    const early = (await listLiveSessionsForStudent(s.id, new Date(start.getTime() - 30 * 60_000)))[0]!;
    expect(early).toMatchObject({ booked: true, joinUrl: null, canCancel: false, seatsLeft: 1 });
    const soon = (await listLiveSessionsForStudent(s.id, new Date(start.getTime() - 10 * 60_000)))[0]!;
    expect(soon.joinUrl).toBe("https://meet.example.com/abc");
    const notBooked = (await listLiveSessionsForStudent(other.id, new Date(start.getTime() - 10 * 60_000)))[0]!;
    expect(notBooked.joinUrl).toBeNull();
    expect(JSON.stringify(notBooked)).not.toContain("meet.example.com");
    expect(await listLiveSessionsForStudent(s.id, new Date(start.getTime() + 3 * HOUR))).toHaveLength(0);
  });

  it("lets a student cancel a seat until one hour before", async () => {
    const start = new Date(Date.now() + 48 * HOUR);
    const id = await session({ startsAt: start });
    const s = await student();
    await bookLiveSession(viewer(s), id);
    await expect(cancelBooking(s.id, id, new Date(start.getTime() - 30 * 60_000))).rejects.toMatchObject({ code: "SESSION_CLOSED" });
    await cancelBooking(s.id, id);
    expect(await db.liveBooking.count()).toBe(0);
    await expect(cancelBooking(s.id, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
