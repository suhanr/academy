import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { AUDIT_ACTIONS, CHANGES_PER_PAGE, listChanges, type Change } from "@/server/security/audit-view";
import { changeText, fieldsText } from "@/server/security/messages";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

const bn = getT("bn");
const log = (action: string, entityType: string, entityId: string, extra: { actorId?: string; meta?: object; createdAt?: Date } = {}) => db.auditLog.create({ data: { action, entityType, entityId, ...extra } });
const only = async (): Promise<Change> => {
  const { changes } = await listChanges(1);
  expect(changes).toHaveLength(1);
  return changes[0];
};

beforeEach(resetDb);

describe("the change log", () => {
  it("says who changed what, with today's names", async () => {
    const admin = await makeUser({ name: "সুহানুর", role: "ADMIN" });
    const course = await makeCourse({ title: "এআই শেখা" });
    await log("course.update", "Course", course.id, { actorId: admin.id, meta: { fields: ["priceBdt", "thumbnailUrl", "coverTheme"] } });
    const change = await only();
    expect(change).toMatchObject({ who: "সুহানুর", what: "এআই শেখা", course: null });
    expect(changeText(change, bn)).toBe("“এআই শেখা” কোর্সের তথ্য বদলেছেন।");
    expect(fieldsText(change.fields, bn)).toBe("দাম, কভার");
  });

  it("names the student, the course and the amount of an order", async () => {
    const student = await makeUser({ name: "রহিম" });
    const course = await makeCourse({ title: "এআই শেখা" });
    await log("order.paid", "Order", "o1", { meta: { userId: student.id, courseId: course.id, amountBdt: 1500 } });
    expect(await only()).toMatchObject({ who: null, what: "রহিম", course: "এআই শেখা", amountBdt: 1500 });
  });

  it("says so when the thing is gone, and uses what the log kept of it", async () => {
    await log("lesson.update", "Lesson", "gone");
    expect(changeText(await only(), bn)).toBe("“(মুছে ফেলা)” পাঠে বদল করেছেন।");
    await resetDb();
    await log("course.delete", "Course", "gone", { meta: { slug: "ai-course" } });
    expect(changeText(await only(), bn)).toContain("ai-course");
  });

  it("has a sentence for every action it knows, and shows any other plainly", async () => {
    const change: Change = { id: "x", at: new Date(), who: null, action: "", what: "X$&", course: null, amountBdt: null, fields: [] };
    for (const lang of ["bn", "en"] as const) {
      for (const action of AUDIT_ACTIONS) expect(changeText({ ...change, action }, getT(lang)), action).toMatch(lang === "bn" ? /^[^{}]+।$/ : /^[^{}]+\.$/);
    }
    expect(changeText({ ...change, action: "robot.dance" }, bn)).toBe("অন্য একটি বদল করেছেন: robot.dance (X$&)");
    expect(changeText({ ...change, action: "robot.dance", what: null }, bn)).toBe("অন্য একটি বদল করেছেন: robot.dance");
  });

  it("survives rows with odd content", async () => {
    await log("constructor", "constructor", "x", { meta: ["a"] });
    await log("course.update", "Course", "x", { meta: { fields: "title", userId: 5 } });
    expect((await listChanges(1)).changes).toHaveLength(2);
  });

  it("leaves out the field names when a form saved everything at once", () => {
    expect(fieldsText(["title", "summary", "description", "priceBdt", "level"], bn)).toBe("");
    expect(fieldsText([], bn)).toBe("");
  });

  it("turns pages, newest first, and stays inside the book", async () => {
    await db.auditLog.createMany({ data: Array.from({ length: CHANGES_PER_PAGE + 3 }, (_, i) => ({ action: "course.create", entityType: "Course", entityId: String(i), createdAt: new Date(1e12 + i) })) });
    const first = await listChanges(NaN);
    expect(first).toMatchObject({ page: 1, pages: 2 });
    expect(first.changes).toHaveLength(CHANGES_PER_PAGE);
    expect(first.changes[0].at.getTime()).toBe(1e12 + CHANGES_PER_PAGE + 2);
    const last = await listChanges(99);
    expect(last.page).toBe(2);
    expect(last.changes).toHaveLength(3);
    for (const page of [-1, 0, 1.5, Infinity]) expect((await listChanges(page)).changes.length).toBeGreaterThan(0);
  });
});
