import { beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { lessonCompletion, neededSec } from "@/server/learning/completion";
import { completeLesson, savePosition } from "@/server/learning/progress";
import { submitQuiz } from "@/server/learning/quiz";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let userId: string;
let lessonId: string;

beforeEach(async () => {
  await resetDb();
  userId = (await makeUser()).id;
  const course = await makeCourse({ status: "PUBLISHED", lessons: 1 });
  lessonId = (await db.lesson.findFirstOrThrow({ where: { module: { courseId: course.id } }, select: { id: true } })).id;
});

const video = (over: Partial<Prisma.VideoUncheckedCreateInput> = {}) =>
  db.video.create({ data: { lessonId, originalName: "a.mp4", sizeBytes: 1, keyHex: "00", status: "READY", durationSec: 100, ...over } });
const quiz = () =>
  db.quiz.create({ data: { lessonId, passPercent: 100, questions: { create: [{ text: "q", options: ["a", "b"], correctIndex: 1, position: 0 }] } } });
const practice = (data: Prisma.InputJsonValue = { items: ["a", "b", "c"] }) => db.practice.create({ data: { lessonId, kind: "ORDER", title: "p", data } });

const t0 = new Date("2026-12-20T10:00:00Z");
const at = (sec: number) => new Date(t0.getTime() + sec * 1000);
const row = () => db.lessonProgress.findFirstOrThrow({ where: { userId, lessonId } });
/** Plays the video straight through, saving every 15 s of real time. */
async function play(from: number, to: number, clock = 0, speed = 1) {
  let done = false;
  for (let p = from; p < to; ) {
    p = Math.min(to, p + 15 * speed);
    clock += 15;
    done = (await savePosition(userId, lessonId, p, at(clock))).completed || done;
  }
  return done;
}

describe("what a lesson needs", () => {
  it("lists only content that is really there", async () => {
    await db.lesson.update({ where: { id: lessonId }, data: { blocks: ["VIDEO", "TEXT", "QUIZ", "PRACTICE", "FILE", "LIVE"] } });
    expect(await lessonCompletion(userId, lessonId)).toEqual({ completed: false, needs: [] });
    await video({ status: "PROCESSING" });
    await db.quiz.create({ data: { lessonId } }); // no questions yet
    await practice({ items: ["only one"] }); // not a usable practice
    expect((await lessonCompletion(userId, lessonId))!.needs).toEqual([]);
  });

  it("names the video, the quiz and the practice until each is done", async () => {
    await video();
    await quiz();
    await practice();
    expect((await lessonCompletion(userId, lessonId))!.needs).toEqual([
      { kind: "VIDEO", done: false, watchSec: 80, leftSec: 80 },
      { kind: "QUIZ", done: false },
      { kind: "PRACTICE", done: false },
    ]);
    await play(0, 60);
    expect((await lessonCompletion(userId, lessonId))!.needs[0]).toEqual({ kind: "VIDEO", done: false, watchSec: 80, leftSec: 20 });
    await play(60, 90, 60);
    expect((await lessonCompletion(userId, lessonId))!.needs[0]).toEqual({ kind: "VIDEO", done: true, watchSec: 80, leftSec: 0 });
  });

  it("does not ask for a video whose length is unknown", async () => {
    await video({ durationSec: null });
    expect((await lessonCompletion(userId, lessonId))!.needs).toEqual([]);
  });

  it("asks for 80% and never for more than a very short clip can give", () => {
    expect(neededSec(100)).toBe(80);
    expect(neededSec(15)).toBe(12);
    expect(neededSec(1)).toBe(0);
  });

  it("answers null for a lesson that is gone", async () => {
    expect(await lessonCompletion(userId, "gone")).toBeNull();
  });
});

describe("a lesson finishes by itself", () => {
  it("when enough of the video was watched, and only once", async () => {
    await video();
    expect(await play(0, 75)).toBe(false);
    expect((await row()).completedAt).toBeNull();
    expect((await savePosition(userId, lessonId, 90, at(90))).completed).toBe(true);
    const first = (await row()).completedAt;
    expect(first).not.toBeNull();
    expect((await savePosition(userId, lessonId, 100, at(105))).completed).toBe(false);
    expect((await row()).completedAt).toEqual(first);
  });

  it("when the last of several things is met, whichever it is", async () => {
    await video();
    await quiz();
    await submitQuiz(userId, lessonId, [1]);
    expect(await db.lessonProgress.count({ where: { completedAt: { not: null } } })).toBe(0);
    expect(await play(0, 90)).toBe(true);
  });

  it("says once when the video part is done, also while other things are open", async () => {
    await video();
    await quiz();
    await play(0, 75);
    expect(await savePosition(userId, lessonId, 90, at(90))).toEqual({ videoDone: true, completed: false });
    expect(await savePosition(userId, lessonId, 100, at(105))).toEqual({ videoDone: false, completed: false });
  });

  it("the finish button works for reading lessons and refuses while something is open", async () => {
    await quiz();
    await expect(completeLesson(userId, lessonId)).rejects.toMatchObject({ code: "NOT_FINISHED" });
    await db.quiz.deleteMany();
    await completeLesson(userId, lessonId);
    expect((await row()).completedAt).not.toBeNull();
  });

  it("a finished lesson stays finished when the trainer adds more to it", async () => {
    await completeLesson(userId, lessonId);
    await video();
    await quiz();
    expect(await lessonCompletion(userId, lessonId)).toMatchObject({ completed: true });
    await completeLesson(userId, lessonId);
  });
});

describe("watched time", () => {
  beforeEach(() => video({ durationSec: 1000 }));

  it("grows with playing, up to twice the real time", async () => {
    await play(0, 60);
    expect(await row()).toMatchObject({ positionSec: 60, watchedSec: 60, watchedAt: at(60) });
    await play(60, 120, 60, 2);
    expect((await row()).watchedSec).toBe(120);
  });

  it("does not count a jump ahead, but goes on from there", async () => {
    await play(0, 30);
    await savePosition(userId, lessonId, 900, at(45));
    expect(await row()).toMatchObject({ positionSec: 900, watchedSec: 30 });
    await savePosition(userId, lessonId, 915, at(60));
    expect((await row()).watchedSec).toBe(45);
  });

  it("does not count a jump as the very first save, nor one after a long break", async () => {
    await savePosition(userId, lessonId, 990, t0);
    expect((await row()).watchedSec).toBe(0);
    await savePosition(userId, lessonId, 10, at(15));
    await savePosition(userId, lessonId, 900, at(100_000));
    expect((await row()).watchedSec).toBe(10);
  });

  it("cannot be hurried by saving very often", async () => {
    await savePosition(userId, lessonId, 0, t0);
    for (let i = 1; i <= 100; i++) await savePosition(userId, lessonId, i * 5, new Date(t0.getTime() + i * 100));
    // ten seconds went by
    expect((await row()).watchedSec).toBeLessThanOrEqual(20);
  });

  it("counts again after going back", async () => {
    await play(0, 60);
    await savePosition(userId, lessonId, 20, at(75));
    expect((await row()).watchedSec).toBe(80);
    await savePosition(userId, lessonId, 35, at(90));
    expect((await row()).watchedSec).toBe(95);
  });

  it("counts two saves of the same moment once", async () => {
    await savePosition(userId, lessonId, 15, at(15));
    await Promise.all([savePosition(userId, lessonId, 30, at(30)), savePosition(userId, lessonId, 30, at(30))]);
    expect((await row()).watchedSec).toBe(30);
  });
});
