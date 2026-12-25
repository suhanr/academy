import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { listAnswers, listFeedback, nextOpenAssignment } from "@/server/portal/inbox";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

const now = new Date("2026-12-20T06:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
let student: { id: string };
let other: { id: string };
let courseId: string;
let lessonId: string;

beforeEach(async () => {
  await resetDb();
  student = await makeUser();
  other = await makeUser();
  const course = await makeCourse({ title: "AI", status: "PUBLISHED" });
  courseId = course.id;
  lessonId = (await db.lesson.findFirstOrThrow({ where: { title: "Lesson 1" } })).id;
  await db.enrollment.create({ data: { userId: student.id, courseId, source: "ADMIN" } });
});

describe("listAnswers", () => {
  it("returns the student's own answered questions of the last weeks, newest first", async () => {
    const ask = (userId: string, body: string, answer: string, answeredAt: Date | null) => db.lessonQuestion.create({ data: { userId, lessonId, body, answer, answeredAt } });
    await ask(student.id, "old", "a", daysAgo(40));
    await ask(student.id, "first", "yes", daysAgo(5));
    await ask(student.id, "second", "no", daysAgo(1));
    await ask(student.id, "waiting", "", null);
    await ask(other.id, "not mine", "x", daysAgo(1));
    const rows = await listAnswers(student.id, now);
    expect(rows.map((r) => [r.body, r.answer])).toEqual([["second", "no"], ["first", "yes"]]);
    expect(rows[0]).toMatchObject({ lessonId, lessonTitle: "Lesson 1", courseTitle: "AI" });
  });
});

describe("feedback and open assignments", () => {
  it("shows recent marks and the assignment that is due first", async () => {
    const make = (title: string, dueAt: Date | null) => db.assignment.create({ data: { courseId, title, maxScore: 10, dueAt } });
    const graded = await make("Graded", null);
    const oldOne = await make("Old", null);
    await make("Later", daysAgo(-9));
    const soon = await make("Soon", daysAgo(-2));
    await make("No date", null);
    await db.assignmentSubmission.create({ data: { assignmentId: graded.id, userId: student.id, body: "x", status: "GRADED", score: 8, feedback: "good", gradedAt: daysAgo(2) } });
    await db.assignmentSubmission.create({ data: { assignmentId: oldOne.id, userId: student.id, body: "x", status: "GRADED", score: 1, feedback: "", gradedAt: daysAgo(50) } });
    expect(await listFeedback(student.id, now)).toEqual([{ assignmentId: graded.id, title: "Graded", score: 8, maxScore: 10, feedback: "good", gradedAt: daysAgo(2) }]);
    expect(await nextOpenAssignment(student.id)).toMatchObject({ id: soon.id, title: "Soon" });
    expect(await nextOpenAssignment(other.id)).toBeNull();
  });
});
