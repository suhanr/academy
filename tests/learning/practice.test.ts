import type { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { shuffleFor } from "@/lib/practice";
import { getPracticeForStudent, PRACTICE_TRIES, submitPractice } from "@/server/learning/practice";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let userId: string;
let lessonId: string;

beforeEach(async () => {
  await resetDb();
  userId = (await makeUser()).id;
  const course = await makeCourse({ status: "PUBLISHED", lessons: 1 });
  lessonId = (await db.lesson.findFirstOrThrow({ where: { module: { courseId: course.id } }, select: { id: true } })).id;
});

const make = (kind: "ORDER" | "SORT" | "WRITE", data: Prisma.InputJsonValue) =>
  db.practice.create({ data: { lessonId, kind, title: "Try it", hint: "Think about the reader", data } });

const ORDER = { items: ["first", "second", "third", "fourth"] };
const SORT = { groups: ["AI", "You"], items: [{ text: "draft", group: 0, why: "fast" }, { text: "decide", group: 1, why: "yours" }, { text: "sum up", group: 0, why: "easy" }] };
const WRITE = { task: "Write a prompt", checklist: ["who reads it", "how long"], minChars: 10, sample: "A finished prompt" };

/** The right answer, in terms of what this student was shown. */
const rightOrder = (id: string) => {
  const shown = shuffleFor(id + userId, ORDER.items.length);
  return ORDER.items.map((_, place) => shown.indexOf(place));
};
const rightSort = (id: string) => shuffleFor(id + userId, SORT.items.length).map((i) => SORT.items[i]!.group);

describe("getPracticeForStudent", () => {
  it("shows a shuffled practice without the answers or the hint", async () => {
    const p = await make("SORT", SORT);
    const view = (await getPracticeForStudent(userId, lessonId))!;
    expect(view).toMatchObject({ title: "Try it", passed: false, last: null, view: { kind: "SORT", groups: ["AI", "You"] } });
    expect(view.view).toHaveProperty("items", shuffleFor(p.id + userId, 3).map((i) => SORT.items[i]!.text));
    const sent = JSON.stringify(view);
    for (const secret of ["fast", "yours", "Think about", '"group":']) expect(sent).not.toContain(secret);
  });

  it("is null without a practice or with one that is not filled in", async () => {
    expect(await getPracticeForStudent(userId, lessonId)).toBeNull();
    await make("ORDER", { items: ["one"] });
    expect(await getPracticeForStudent(userId, lessonId)).toBeNull();
    await expect(submitPractice(userId, lessonId, [0])).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("submitPractice", () => {
  it("ORDER: a wrong try gives the hint and never the answer, the right one finishes the lesson", async () => {
    const p = await make("ORDER", ORDER);
    const right = rightOrder(p.id);
    const wrong = [right[1]!, right[0]!, right[2]!, right[3]!];
    expect(await submitPractice(userId, lessonId, wrong)).toEqual({ passed: false, wrong: 2, hint: "Think about the reader", completed: false });
    expect(await db.lessonProgress.count()).toBe(0);
    expect((await getPracticeForStudent(userId, lessonId))!.last).toEqual({ answer: wrong, result: { passed: false, wrong: 2 } });
    expect(await submitPractice(userId, lessonId, right)).toEqual({ passed: true, wrong: 0, completed: true });
    expect(await db.practiceAttempt.count()).toBe(2);
    expect((await db.lessonProgress.findFirstOrThrow()).completedAt).not.toBeNull();
  });

  it("SORT: explains every item once it is right, also after a reload", async () => {
    const p = await make("SORT", SORT);
    const right = rightSort(p.id);
    const res = await submitPractice(userId, lessonId, right);
    const why = shuffleFor(p.id + userId, 3).map((i) => SORT.items[i]!.why);
    expect(res).toEqual({ passed: true, wrong: 0, why, completed: true });
    // a wrong try afterwards does not take the pass away
    await submitPractice(userId, lessonId, right.map((g) => 1 - g));
    expect(await getPracticeForStudent(userId, lessonId)).toMatchObject({ passed: true, last: { answer: right, result: { passed: true, why } } });
  });

  it("WRITE: needs enough text and every point, then shows the sample", async () => {
    await make("WRITE", WRITE);
    expect((await getPracticeForStudent(userId, lessonId))!.view).toEqual({ kind: "WRITE", task: "Write a prompt", checklist: WRITE.checklist, minChars: 10 });
    const half = await submitPractice(userId, lessonId, { text: "long enough text", checked: [0] });
    expect(half).toEqual({ passed: false, wrong: 1, hint: "Think about the reader", completed: false });
    // the draft survives a reload
    expect((await getPracticeForStudent(userId, lessonId))!.last).toMatchObject({ answer: { text: "long enough text", checked: [0] } });
    const res = await submitPractice(userId, lessonId, { text: "long enough text", checked: [0, 1, 1, "x", 77] });
    expect(res).toMatchObject({ passed: true, sample: "A finished prompt" });
    // only what belongs to the practice is stored
    expect((await db.practiceAttempt.findFirstOrThrow({ where: { passed: true } })).answer).toEqual({ text: "long enough text", checked: [0, 1] });
  });

  it("refuses malformed answers without storing them", async () => {
    await make("ORDER", ORDER);
    for (const bad of [null, "x", [0, 1], [0, 0, 1, 2], [0, 1, 2, 9], { text: "x", checked: [] }]) {
      await expect(submitPractice(userId, lessonId, bad)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
    expect(await db.practiceAttempt.count()).toBe(0);
  });

  it("stops guessing in a hurry, per student", async () => {
    await make("ORDER", ORDER);
    for (let i = 0; i < PRACTICE_TRIES.max; i++) await submitPractice(userId, lessonId, [0, 1, 2, 3]);
    await expect(submitPractice(userId, lessonId, [0, 1, 2, 3])).rejects.toMatchObject({ code: "TOO_MANY" });
    const other = (await makeUser()).id;
    await submitPractice(other, lessonId, [0, 1, 2, 3]);
  });

  it("asks again when the trainer changed the practice, but keeps the pass", async () => {
    const p = await make("ORDER", ORDER);
    await submitPractice(userId, lessonId, rightOrder(p.id));
    await db.practice.update({ where: { id: p.id }, data: { data: { items: ["x", "y", "z"] } } });
    expect(await getPracticeForStudent(userId, lessonId)).toMatchObject({ passed: true, last: null });
  });
});
