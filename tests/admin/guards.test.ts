import { beforeEach, describe, expect, it, vi } from "vitest";

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`NEXT_REDIRECT:${url}`);
  }
}

// The only seam mocked on the auth side is the cookie read: sessions, users and
// role checks are the real thing against the real test database.
const readSessionToken = vi.fn<() => Promise<string | undefined>>();
vi.mock("@/server/auth/cookies", () => ({
  readSessionToken: () => readSessionToken(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string): never => {
    throw new RedirectSignal(url);
  },
  notFound: (): never => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { db } from "@/lib/db";
import { ForbiddenError } from "@/server/auth/guards";
import { createSession } from "@/server/auth/session";
import * as adminActions from "@/server/admin/actions";
import * as builderActions from "@/server/builder/actions";
import { getLessonData } from "@/server/builder/content";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

type Fixtures = {
  draftCourseId: string;
  spareCourseId: string;
  draftRevision: number;
  textVersion: string;
  fileId: string;
  lessonIds: string[];
  orderId: string;
  targetEmail: string;
  studentId: string;
  publishedCourseId: string;
  noticeId: string;
  assignmentId: string;
  submissionId: string;
  couponId: string;
  reportId: string;
  requestId: string;
};

function fd(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

// One realistic-but-minimal call per exported action. The calls use REAL ids, so
// an action that forgot its guard would really change the database.
function argsFor(fx: Fixtures): Record<string, unknown[]> {
  return {
    createCourseAction: [
      fd({ title: "Sneaky" }),
    ],
    deleteCourseAction: [fx.spareCourseId],
    loadCourseAction: [fx.draftCourseId],
    saveCourseAction: [
      fx.draftCourseId,
      { revision: fx.draftRevision, facts: { title: "Hijacked" }, modules: [], confirmed: fx.lessonIds },
    ],
    setPublishedAction: [fx.publishedCourseId, false],
    duplicateCourseAction: [fx.draftCourseId, "Sneaky"],
    loadLessonAction: [fx.draftCourseId, fx.lessonIds[0]],
    saveContentAction: [fx.lessonIds[0], fx.textVersion, { kind: "TEXT", data: "Hijacked" }],
    clearBlockAction: [fx.lessonIds[0], "TEXT"],
    setLessonMinutesAction: [fx.lessonIds[0], 5],
    renameLessonFileAction: [fx.fileId, "Hijacked"],
    deleteLessonFileAction: [fx.fileId],
    saveLessonLiveAction: [
      fx.draftCourseId,
      fx.lessonIds[0],
      null,
      { title: "Sneaky", startsAt: "2099-01-01T10:00", durationMin: 60, capacity: 10, meetingUrl: "https://meet.example.com/x" },
    ],
    markOrderPaidAction: [fx.orderId],
    cancelOrderAction: [fx.orderId],
    updateMediaAction: [
      "aaaaaaaaaaaaaaaaaaaaaaaaa",
      fd({ title: "x", altText: "" }),
    ],
    deleteMediaAction: ["aaaaaaaaaaaaaaaaaaaaaaaaa"],
    saveHeroVideoAction: [fd({ video: "" })],
    enrollManuallyAction: [
      fd({ email: fx.targetEmail, courseId: fx.draftCourseId }),
    ],
    setStudentPasswordAction: [fx.studentId],
    retryVideoAction: [fx.lessonIds[0]],
    createLiveSessionAction: [
      fx.draftCourseId,
      fd({
        title: "Sneaky",
        startsAt: "2099-01-01T10:00",
        durationMin: "60",
        capacity: "10",
        meetingUrl: "https://meet.example.com/x",
      }),
    ],
    cancelLiveSessionAction: [fx.lessonIds[0]],
    createNoticeAction: [
      fd({ title: "Sneaky", body: "b", kind: "GENERAL", courseId: "" }),
    ],
    deleteNoticeAction: [fx.noticeId],
    createAssignmentAction: [
      fd({
        courseId: fx.publishedCourseId,
        title: "Sneaky",
        instructions: "i",
        maxScore: "10",
      }),
    ],
    deleteAssignmentAction: [fx.assignmentId],
    gradeSubmissionAction: [
      fx.submissionId,
      fd({ score: "10", feedback: "ok" }),
    ],
    createCouponAction: [fd({ code: "SNEAKY", kind: "percent", value: "100" })],
    setCouponActiveAction: [fx.couponId, false],
    deleteCouponAction: [fx.couponId],
    saveHomeSettingsAction: [
      fd({ featuredCourse: fx.publishedCourseId, heroImage: "" }),
    ],
    saveContactAction: [fd({ phone: "01700000000", email: "x@example.com", payment: "Send it here" })],
    saveDeckAction: [fx.draftCourseId, fd({ cards: "Sneaky | card" })],
    resolveReportAction: [fx.reportId],
    deleteReportAction: [fx.reportId],
    setRequestStatusAction: [fx.requestId, "DECLINED"],
    deleteRequestAction: [fx.requestId],
  };
}

async function snapshot() {
  const [
    courses,
    modules,
    lessons,
    orders,
    enrollments,
    auditLogs,
    quizzes,
    videos,
    liveSessions,
    notices,
    assignments,
    submissions,
    coupons,
    settings,
    flashcards,
    reports,
    requests,
    lessonFiles,
    users,
  ] = await Promise.all([
    db.course.findMany({ orderBy: { id: "asc" } }),
    db.module.findMany({ orderBy: { id: "asc" } }),
    db.lesson.findMany({ orderBy: { id: "asc" } }),
    db.order.findMany({ orderBy: { id: "asc" } }),
    db.enrollment.findMany({ orderBy: { id: "asc" } }),
    db.auditLog.findMany({ orderBy: { id: "asc" } }),
    db.quiz.findMany({ orderBy: { id: "asc" } }),
    db.video.findMany({ orderBy: { id: "asc" } }),
    db.liveSession.findMany({ orderBy: { id: "asc" } }),
    db.notice.findMany({ orderBy: { id: "asc" } }),
    db.assignment.findMany({ orderBy: { id: "asc" } }),
    db.assignmentSubmission.findMany({ orderBy: { id: "asc" } }),
    db.coupon.findMany({ orderBy: { id: "asc" } }),
    db.siteSetting.findMany({ orderBy: { key: "asc" } }),
    db.flashcard.findMany({ orderBy: { id: "asc" } }),
    db.lessonReport.findMany({ orderBy: { id: "asc" } }),
    db.courseRequest.findMany({ orderBy: { id: "asc" } }),
    db.lessonFile.findMany({ orderBy: { id: "asc" } }),
    db.user.findMany({ orderBy: { id: "asc" } }),
  ]);
  return {
    courses,
    modules,
    lessons,
    orders,
    enrollments,
    auditLogs,
    quizzes,
    videos,
    liveSessions,
    notices,
    assignments,
    submissions,
    coupons,
    settings,
    flashcards,
    reports,
    requests,
    lessonFiles,
    users,
  };
}

let admin: { id: string };
let student: { id: string };
let adminToken: string;
let studentToken: string;
let fx: Fixtures;

beforeEach(async () => {
  await resetDb();
  readSessionToken.mockReset();
  admin = await makeUser({ role: "ADMIN" });
  student = await makeUser();
  const target = await makeUser();
  adminToken = await createSession(admin.id);
  studentToken = await createSession(student.id);

  const draft = await makeCourse({ lessons: 2 });
  const spare = await makeCourse({ lessons: 1 });
  const published = await makeCourse({ status: "PUBLISHED", priceBdt: 700 });
  const mod = await db.module.findFirstOrThrow({
    where: { courseId: draft.id },
  });
  const lessons = await db.lesson.findMany({
    where: { moduleId: mod.id },
    orderBy: { position: "asc" },
  });
  const order = await db.order.create({
    data: {
      userId: student.id,
      courseId: published.id,
      amountBdt: 700,
      status: "PENDING",
      gateway: "manual",
    },
  });
  const notice = await db.notice.create({
    data: { title: "Hello", body: "", kind: "GENERAL" },
  });
  const assignment = await db.assignment.create({
    data: { courseId: published.id, title: "Task", instructions: "" },
  });
  const submission = await db.assignmentSubmission.create({
    data: { assignmentId: assignment.id, userId: student.id, body: "answer" },
  });
  const coupon = await db.coupon.create({
    data: { code: "LAUNCH", percentOff: 50 },
  });
  const report = await db.lessonReport.create({
    data: { userId: student.id, lessonId: lessons[0].id, message: "typo" },
  });
  const request = await db.courseRequest.create({
    data: { userId: student.id, title: "Rust" },
  });
  await db.lesson.update({ where: { id: lessons[0].id }, data: { body: "Text" } });
  const file = await db.lessonFile.create({
    data: { lessonId: lessons[0].id, title: "f", fileName: "f.pdf", mimeType: "application/pdf", sizeBytes: 1 },
  });
  fx = {
    fileId: file.id,
    draftRevision: draft.updatedAt.getTime(),
    textVersion: (await getLessonData(draft.id, lessons[0].id)).text.version,
    reportId: report.id,
    requestId: request.id,
    noticeId: notice.id,
    assignmentId: assignment.id,
    submissionId: submission.id,
    couponId: coupon.id,
    draftCourseId: draft.id,
    spareCourseId: spare.id,
    lessonIds: lessons.map((l) => l.id),
    orderId: order.id,
    targetEmail: target.email,
    studentId: target.id,
    publishedCourseId: published.id,
  };
});

const actions = { ...adminActions, ...builderActions };
const exported = Object.entries(actions);

describe("admin action exports", () => {
  it("only exports async functions (a 'use server' file may export nothing else)", () => {
    expect(exported.length).toBeGreaterThan(0);
    for (const [name, fn] of exported) {
      expect(typeof fn, name).toBe("function");
      expect(
        (fn as { constructor: { name: string } }).constructor.name,
        name,
      ).toBe("AsyncFunction");
    }
  });

  it("the argument table covers every exported action (and nothing stale)", () => {
    expect(Object.keys(argsFor(fx)).sort()).toEqual(
      exported.map(([n]) => n).sort(),
    );
  });
});

describe.each([
  ["a logged-in STUDENT", () => studentToken],
  ["an anonymous visitor (no cookie)", () => undefined],
  ["a garbage session token", () => "not-a-real-token"],
])("%s calling admin actions directly", (_label, token) => {
  it("is refused by EVERY action with ForbiddenError and nothing changes", async () => {
    readSessionToken.mockImplementation(async () => token());
    const table = argsFor(fx);
    const before = await snapshot();
    for (const [name, fn] of exported) {
      const args = table[name];
      expect(args, `no args for ${name}`).toBeDefined();
      await expect(
        (fn as (...a: unknown[]) => Promise<unknown>)(...args),
        name,
      ).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("is refused before the arguments are even looked at", async () => {
    readSessionToken.mockImplementation(async () => token());
    for (const [name, fn] of exported) {
      await expect(
        (fn as (...a: unknown[]) => Promise<unknown>)(undefined, undefined),
        name,
      ).rejects.toBeInstanceOf(ForbiddenError);
    }
  });
});

describe("an ADMIN", () => {
  beforeEach(() => readSessionToken.mockImplementation(async () => adminToken));

  it("createCourseAction creates a draft course from just a name, returns its id and audits the admin", async () => {
    const res = await actions.createCourseAction(fd({ title: "Intro to AI" }));
    expect(res).toMatchObject({ ok: true });
    const id = (res as { id: string }).id;
    expect(await db.course.findUniqueOrThrow({ where: { id } })).toMatchObject({ title: "Intro to AI", priceBdt: 0, status: "DRAFT" });
    const audit = await db.auditLog.findFirstOrThrow({ where: { action: "course.create", entityId: id } });
    expect(audit.actorId).toBe(admin.id);
    const before = await db.course.count();
    expect(await actions.createCourseAction(fd({ title: "  " }))).toEqual({ ok: false, error: "admin.error.invalidInput" });
    expect(await db.course.count()).toBe(before);
  });

  it("saveCourseAction saves, and names a change made in another tab", async () => {
    const save = (title: string) => actions.saveCourseAction(fx.draftCourseId, { revision: fx.draftRevision, facts: { title } });
    expect(await save("One")).toMatchObject({ ok: true, revision: expect.any(Number) });
    expect(await save("Two")).toEqual({ ok: false, error: "builder.error.conflict" });
    expect(await actions.saveCourseAction(fx.draftCourseId, "oops" as never)).toEqual({ ok: false, error: "admin.error.invalidInput" });
    expect(await actions.saveCourseAction("nope", { revision: 1 })).toEqual({ ok: false, error: "admin.error.notFound" });
  });

  it("setPublishedAction publishes only a finished course, and takes it offline again", async () => {
    expect(await actions.setPublishedAction(fx.draftCourseId, true)).toEqual({ ok: false, error: "builder.error.notReady" });
    await db.lesson.updateMany({ where: { id: { in: fx.lessonIds } }, data: { body: "Text" } });
    expect(await actions.setPublishedAction(fx.draftCourseId, true)).toMatchObject({ ok: true });
    expect((await db.course.findUniqueOrThrow({ where: { id: fx.draftCourseId } })).status).toBe("PUBLISHED");
    expect(await db.auditLog.findFirst({ where: { action: "course.publish" } })).toMatchObject({ actorId: admin.id, entityId: fx.draftCourseId });
    expect(await actions.setPublishedAction(fx.draftCourseId, false)).toMatchObject({ ok: true });
    await db.lesson.deleteMany({ where: { id: { in: fx.lessonIds } } });
    expect(await actions.setPublishedAction(fx.draftCourseId, true)).toEqual({ ok: false, error: "admin.error.noLessons" });
    expect(await actions.setPublishedAction("nope", true)).toEqual({ ok: false, error: "admin.error.notFound" });
  });

  it("the lesson actions check their arguments", async () => {
    const bad = { ok: false, error: "admin.error.invalidInput" };
    expect(await actions.clearBlockAction(fx.lessonIds[0]!, "EVERYTHING")).toEqual(bad);
    expect(await actions.saveContentAction(fx.lessonIds[0]!, fx.textVersion, { kind: "HTML", data: "<b>" } as never)).toEqual(bad);
    expect(await actions.setLessonMinutesAction(fx.lessonIds[0]!, "5" as never)).toEqual(bad);
    const live = { title: "Q&A", startsAt: "2099-01-01T19:30", durationMin: 60, capacity: 10, meetingUrl: "https://meet.example.com/x" };
    expect(await actions.saveLessonLiveAction(fx.draftCourseId, fx.lessonIds[0]!, null, { ...live, startsAt: "tomorrow" })).toEqual(bad);
    expect(await actions.saveLessonLiveAction(fx.draftCourseId, fx.lessonIds[0]!, null, live)).toEqual({ ok: true });
    // Typed on the Bangladesh clock.
    expect(await db.liveSession.findFirstOrThrow()).toMatchObject({ lessonId: fx.lessonIds[0], startsAt: new Date("2099-01-01T13:30:00Z") });
  });

  it("markOrderPaidAction pays, enrolls, audits - and clicking twice stays at one enrollment", async () => {
    expect(await actions.markOrderPaidAction(fx.orderId)).toEqual({ ok: true });
    expect(await actions.markOrderPaidAction(fx.orderId)).toEqual({ ok: true });
    expect(
      (await db.order.findUniqueOrThrow({ where: { id: fx.orderId } })).status,
    ).toBe("PAID");
    expect(
      await db.enrollment.count({
        where: { userId: student.id, courseId: fx.publishedCourseId },
      }),
    ).toBe(1);
    const audits = await db.auditLog.findMany({
      where: { action: "order.paid" },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0].actorId).toBe(admin.id);
  });

  it("cancelOrderAction cancels a pending order, and refuses to cancel a paid one", async () => {
    expect(await actions.cancelOrderAction(fx.orderId)).toEqual({ ok: true });
    expect(
      (await db.order.findUniqueOrThrow({ where: { id: fx.orderId } })).status,
    ).toBe("CANCELLED");
    expect(await actions.markOrderPaidAction(fx.orderId)).toEqual({
      ok: false,
      error: "admin.error.orderCancelled",
    });

    const other = await db.order.create({
      data: {
        userId: student.id,
        courseId: fx.draftCourseId,
        amountBdt: 10,
        status: "PENDING",
        gateway: "manual",
      },
    });
    await actions.markOrderPaidAction(other.id);
    expect(await actions.cancelOrderAction(other.id)).toEqual({
      ok: false,
      error: "admin.error.alreadyPaid",
    });
  });

  it("enrollManuallyAction enrolls by email (case-insensitive) with the admin as actor", async () => {
    const res = await actions.enrollManuallyAction(
      fd({
        email: ` ${fx.targetEmail.toUpperCase()} `,
        courseId: fx.draftCourseId,
      }),
    );
    expect(res).toEqual({ ok: true });
    const enrollment = await db.enrollment.findFirstOrThrow({
      where: { courseId: fx.draftCourseId },
    });
    expect(enrollment.source).toBe("ADMIN");
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: "enrollment.manual" },
    });
    expect(audit.actorId).toBe(admin.id);
  });

  it("enrollManuallyAction reports an unknown student or course as not found", async () => {
    expect(
      await actions.enrollManuallyAction(
        fd({ email: "nobody@example.com", courseId: fx.draftCourseId }),
      ),
    ).toEqual({
      ok: false,
      error: "admin.error.notFound",
    });
    expect(
      await actions.enrollManuallyAction(
        fd({ email: fx.targetEmail, courseId: "nope" }),
      ),
    ).toEqual({
      ok: false,
      error: "admin.error.notFound",
    });
    expect(await db.enrollment.count()).toBe(0);
  });

  it("deleteCourseAction deletes an unused course but refuses one with orders/enrollments", async () => {
    expect(await actions.deleteCourseAction(fx.spareCourseId)).toEqual({
      ok: true,
    });
    expect(await db.course.count({ where: { id: fx.spareCourseId } })).toBe(0);
    expect(await actions.deleteCourseAction(fx.publishedCourseId)).toEqual({
      ok: false,
      error: "admin.error.hasEnrollments",
    });
    expect(await db.course.count({ where: { id: fx.publishedCourseId } })).toBe(
      1,
    );
    expect(await actions.deleteCourseAction("")).toEqual({
      ok: false,
      error: "admin.error.invalidInput",
    });
  });

  it("returns a generic key for unexpected failures and never leaks the message", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const boom = vi
      .spyOn(db, "$transaction")
      .mockRejectedValueOnce(new Error("secret internals\nsecond line"));
    const res = await actions.setPublishedAction(fx.draftCourseId, true);
    boom.mockRestore();
    expect(res).toEqual({ ok: false, error: "error.generic" });
    const logged = spy.mock.calls.flat().join(" ");
    expect(logged).toContain("secret internals");
    expect(logged).not.toContain("second line");
    spy.mockRestore();
  });
});
