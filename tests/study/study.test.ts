import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { LearnError } from "@/server/learning/errors";
import { deckSummary, dueCards, formatCardText, getDeckForEdit, parseCardText, reviewCard, saveDeck } from "@/server/study/flashcards";
import { addNote, deleteNote, listAllNotes, listLessonNotes, NOTE_LIMITS } from "@/server/study/notes";
import { getPreviewLesson, isPublicPreviewLesson, setLessonPreview } from "@/server/study/preview";
import { countOpenReports, listReports, reportLesson, REPORT_LIMITS, resolveReport } from "@/server/study/reports";
import { createCourseRequest, listRequestsForAdmin, listRequestsForStudent, REQUEST_LIMITS, setRequestStatus } from "@/server/study/requests";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let admin: { id: string; role: "ADMIN" };
let student: { id: string; role: "STUDENT" };
let outsider: { id: string; role: "STUDENT" };
let courseId: string;
let courseSlug: string;
let lessons: { id: string }[];

beforeEach(async () => {
  await resetDb();
  const a = await makeUser({ role: "ADMIN" });
  const s = await makeUser();
  const o = await makeUser();
  admin = { id: a.id, role: "ADMIN" };
  student = { id: s.id, role: "STUDENT" };
  outsider = { id: o.id, role: "STUDENT" };
  const course = await makeCourse({ status: "PUBLISHED", lessons: 3 });
  courseId = course.id;
  courseSlug = course.slug;
  lessons = await db.lesson.findMany({ where: { module: { courseId } }, orderBy: { position: "asc" }, select: { id: true } });
  await db.enrollment.create({ data: { userId: student.id, courseId, source: "ADMIN" } });
});

const rejects = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });

describe("free preview", () => {
  it("is visible to anyone only when the lesson is flagged and the course published", async () => {
    const id = lessons[0]!.id;
    expect(await getPreviewLesson(courseSlug, id)).toBeNull();
    expect(await isPublicPreviewLesson(id)).toBe(false);

    await setLessonPreview(id, true, admin.id);
    expect(await getPreviewLesson(courseSlug, id)).toMatchObject({ id, course: { id: courseId } });
    expect(await isPublicPreviewLesson(id)).toBe(true);
    expect(await getPreviewLesson(courseSlug, lessons[1]!.id)).toBeNull(); // not flagged
    expect(await getPreviewLesson("another-course", id)).toBeNull(); // wrong course slug

    await db.course.update({ where: { id: courseId }, data: { status: "DRAFT" } });
    expect(await getPreviewLesson(courseSlug, id)).toBeNull();
    expect(await isPublicPreviewLesson(id)).toBe(false);
  });

  it("lists the other previews of the course and writes an audit entry", async () => {
    await setLessonPreview(lessons[0]!.id, true, admin.id);
    await setLessonPreview(lessons[2]!.id, true, admin.id);
    const view = await getPreviewLesson(courseSlug, lessons[0]!.id);
    expect(view?.siblings.map((l) => l.id)).toEqual([lessons[2]!.id]);
    expect(await db.auditLog.count({ where: { action: "lesson.previewOn" } })).toBe(2);
    await setLessonPreview(lessons[0]!.id, false, admin.id);
    expect(await isPublicPreviewLesson(lessons[0]!.id)).toBe(false);
    await rejects(setLessonPreview("missing", true, admin.id), "NOT_FOUND");
  });

  it("hands over the reading text, and says when a task waits for students", async () => {
    const id = lessons[0]!.id;
    await setLessonPreview(id, true, admin.id);
    await db.lesson.update({ where: { id }, data: { body: "## Read me", durationSec: 90 } });
    expect(await getPreviewLesson(courseSlug, id)).toMatchObject({ body: "## Read me", durationSec: 90, video: null, hasTask: false });

    await db.quiz.create({ data: { lessonId: id } });
    expect(await getPreviewLesson(courseSlug, id)).toMatchObject({ hasTask: true });
  });

  it("rejects malformed ids without querying wildly", async () => {
    expect(await getPreviewLesson("", "x")).toBeNull();
    expect(await getPreviewLesson(courseSlug, "x".repeat(100))).toBeNull();
  });
});

describe("notes", () => {
  it("lets an enrolled student add, list and delete their own notes", async () => {
    const id = lessons[0]!.id;
    await addNote(student, id, "  remember this  ");
    await addNote(student, id, "second");
    const notes = await listLessonNotes(student.id, id);
    expect(notes.map((n) => n.body).sort()).toEqual(["remember this", "second"]);
    const groups = await listAllNotes(student.id);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ lessonId: id, courseSlug });
    expect(groups[0]!.notes).toHaveLength(2);
    await deleteNote(student.id, notes[0]!.id);
    expect(await listLessonNotes(student.id, id)).toHaveLength(1);
  });

  it("keeps notes private and refuses lessons the student cannot open", async () => {
    const id = lessons[0]!.id;
    await addNote(student, id, "mine");
    const note = (await listLessonNotes(student.id, id))[0]!;
    await rejects(deleteNote(outsider.id, note.id), "NOT_FOUND");
    expect(await listLessonNotes(outsider.id, id)).toEqual([]);
    await rejects(addNote(outsider, id, "hi"), "NOT_FOUND");
  });

  it("validates the text and caps the notes per lesson", async () => {
    const id = lessons[0]!.id;
    await rejects(addNote(student, id, "   "), "INVALID_INPUT");
    await rejects(addNote(student, id, 42), "INVALID_INPUT");
    await rejects(addNote(student, id, "x".repeat(NOTE_LIMITS.maxLength + 1)), "INVALID_INPUT");
    await db.lessonNote.createMany({ data: Array.from({ length: NOTE_LIMITS.perLesson }, () => ({ userId: student.id, lessonId: id, body: "n" })) });
    await rejects(addNote(student, id, "one too many"), "TOO_MANY");
  });

  it("lets an admin note any lesson", async () => {
    await addNote(admin, lessons[1]!.id, "admin note");
    expect(await listLessonNotes(admin.id, lessons[1]!.id)).toHaveLength(1);
  });
});

describe("mistake reports", () => {
  it("records a report from an enrolled student and lets the trainer resolve it", async () => {
    await reportLesson(student, lessons[0]!.id, "  Typo in the title  ");
    expect(await countOpenReports()).toBe(1);
    const [row] = await listReports();
    expect(row).toMatchObject({ message: "Typo in the title", status: "OPEN", lesson: { id: lessons[0]!.id, courseId } });
    await resolveReport(row!.id, admin.id);
    expect(await countOpenReports()).toBe(0);
    expect((await listReports())[0]).toMatchObject({ status: "RESOLVED" });
    await rejects(resolveReport(row!.id, admin.id), "NOT_FOUND"); // already resolved
    expect(await db.auditLog.count({ where: { action: "report.resolve" } })).toBe(1);
  });

  it("refuses outsiders, empty and oversized messages, and floods", async () => {
    const id = lessons[0]!.id;
    await rejects(reportLesson(outsider, id, "hi"), "NOT_FOUND");
    await rejects(reportLesson(student, id, " "), "INVALID_INPUT");
    await rejects(reportLesson(student, id, "x".repeat(REPORT_LIMITS.maxLength + 1)), "INVALID_INPUT");
    for (let i = 0; i < REPORT_LIMITS.perDay; i++) await reportLesson(student, id, `m${i}`);
    await rejects(reportLesson(student, id, "one more"), "TOO_MANY");
    // the limit is per day: a day later it works again
    await reportLesson(student, id, "tomorrow", new Date(Date.now() + 25 * 3600 * 1000));
  });

  it("lists open reports before resolved ones", async () => {
    const id = lessons[0]!.id;
    await reportLesson(student, id, "first");
    await reportLesson(student, id, "second");
    const first = (await listReports()).find((r) => r.message === "first")!;
    await resolveReport(first.id, admin.id);
    expect((await listReports()).map((r) => r.message)).toEqual(["second", "first"]);
  });
});

describe("course requests", () => {
  it("lets a student ask for a course and the trainer move it along", async () => {
    await createCourseRequest(student.id, { title: " Rust for beginners ", details: "I know C" });
    expect(await listRequestsForStudent(student.id)).toMatchObject([{ title: "Rust for beginners", status: "OPEN" }]);
    const [row] = await listRequestsForAdmin();
    expect(row).toMatchObject({ details: "I know C", student: { email: expect.any(String) } });
    await setRequestStatus(row!.id, "PLANNED", admin.id);
    expect((await listRequestsForStudent(student.id))[0]!.status).toBe("PLANNED");
    await rejects(setRequestStatus(row!.id, "WHATEVER", admin.id), "INVALID_INPUT");
    await rejects(setRequestStatus("missing", "DONE", admin.id), "NOT_FOUND");
  });

  it("validates input and limits open requests per student", async () => {
    await rejects(createCourseRequest(student.id, { title: "ab" }), "INVALID_INPUT");
    await rejects(createCourseRequest(student.id, { title: "x".repeat(REQUEST_LIMITS.title + 1) }), "INVALID_INPUT");
    await rejects(createCourseRequest(student.id, { title: "fine title", details: "x".repeat(REQUEST_LIMITS.details + 1) }), "INVALID_INPUT");
    await rejects(createCourseRequest(student.id, { title: 5 }), "INVALID_INPUT");
    for (let i = 0; i < REQUEST_LIMITS.openPerUser; i++) await createCourseRequest(student.id, { title: `Course ${i}` });
    await rejects(createCourseRequest(student.id, { title: "Another" }), "TOO_MANY");
    // answered requests no longer count against the limit
    const [first] = await listRequestsForAdmin();
    await setRequestStatus(first!.id, "DONE", admin.id);
    await createCourseRequest(student.id, { title: "Another" });
  });
});

describe("flashcards", () => {
  it("parses and formats 'front | back' lines", () => {
    expect(parseCardText("Capital of France? | Paris\n\n  2 + 2 | 4 | really  ")).toEqual([
      { front: "Capital of France?", back: "Paris" },
      { front: "2 + 2", back: "4 | really" },
    ]);
    expect(formatCardText([{ front: "a", back: "b" }])).toBe("a | b");
    for (const bad of ["", "no bar here", "front |", "| back", "a | b\nbroken", "x".repeat(501) + " | y"]) expect(parseCardText(bad), bad).toBeNull();
  });

  it("saves a deck, keeping the rows (and reviews) of cards whose front is unchanged", async () => {
    await saveDeck(courseId, [{ front: "A", back: "1" }, { front: "B", back: "2" }, { front: "C", back: "3" }], admin.id);
    const before = await db.flashcard.findMany({ where: { courseId }, orderBy: { position: "asc" } });
    await reviewCard(student, before[0]!.id, 2);

    await saveDeck(courseId, [{ front: "C", back: "3 (edited)" }, { front: "A", back: "1 (edited)" }, { front: "D", back: "4" }], admin.id);
    const after = await db.flashcard.findMany({ where: { courseId }, orderBy: { position: "asc" } });
    expect(after.map((c) => c.front)).toEqual(["C", "A", "D"]);
    expect(after[1]!.id).toBe(before[0]!.id); // "A" kept its row
    expect(after[1]!.back).toBe("1 (edited)");
    expect(await db.cardReview.count({ where: { cardId: before[0]!.id } })).toBe(1);
    expect(await db.flashcard.count({ where: { id: before[1]!.id } })).toBe(0); // "B" removed
    expect(await getDeckForEdit(courseId)).toHaveLength(3);

    await saveDeck(courseId, [], admin.id);
    expect(await db.flashcard.count({ where: { courseId } })).toBe(0);
    await rejects(saveDeck("missing", [{ front: "A", back: "1" }], admin.id), "NOT_FOUND");
    await rejects(saveDeck(courseId, [{ front: "", back: "x" }], admin.id), "INVALID_INPUT");
  });

  it("serves new cards first in deck order, then schedules reviews", async () => {
    await saveDeck(courseId, [{ front: "A", back: "1" }, { front: "B", back: "2" }, { front: "C", back: "3" }], admin.id);
    const now = new Date("2026-12-17T10:00:00Z");
    expect(await deckSummary(student.id, courseId, now)).toEqual({ total: 3, due: 3 });
    const queue = await dueCards(student, courseId, now);
    expect(queue.map((c) => c.front)).toEqual(["A", "B", "C"]);

    await reviewCard(student, queue[0]!.id, 2, now); // good: due tomorrow
    await reviewCard(student, queue[1]!.id, 0, now); // again: due in 10 minutes
    expect(await deckSummary(student.id, courseId, now)).toEqual({ total: 3, due: 1 });
    expect((await dueCards(student, courseId, now)).map((c) => c.front)).toEqual(["C"]);

    const later = new Date(now.getTime() + 11 * 60 * 1000);
    expect((await dueCards(student, courseId, later)).map((c) => c.front)).toEqual(["B", "C"]); // overdue first
    const tomorrow = new Date(now.getTime() + 25 * 3600 * 1000);
    // overdue cards come first, the one that has waited longest ahead; new cards follow
    expect((await dueCards(student, courseId, tomorrow)).map((c) => c.front)).toEqual(["B", "A", "C"]);
    expect(await dueCards(student, courseId, now, 1)).toHaveLength(1);
  });

  it("is per student, and only for people who may open the course", async () => {
    await saveDeck(courseId, [{ front: "A", back: "1" }], admin.id);
    const [card] = await dueCards(student, courseId);
    await reviewCard(student, card!.id, 3);
    await rejects(dueCards(outsider, courseId), "NOT_FOUND");
    await rejects(reviewCard(outsider, card!.id, 2), "NOT_FOUND");
    await rejects(reviewCard(student, card!.id, 7), "INVALID_INPUT");
    await rejects(reviewCard(student, "missing", 2), "NOT_FOUND");
    expect(await db.cardReview.count({ where: { userId: outsider.id } })).toBe(0);
    expect((await deckSummary(outsider.id, courseId)).due).toBe(1);
  });
});

describe("study errors", () => {
  it("are LearnErrors so actions map them to messages", async () => {
    await expect(addNote(student, lessons[0]!.id, "")).rejects.toBeInstanceOf(LearnError);
  });
});
