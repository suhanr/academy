import { beforeEach, describe, expect, it, vi } from "vitest";

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`NEXT_REDIRECT:${url}`);
  }
}

// Only the cookie read is mocked: sessions, users, courses and orders are real.
const readSessionToken = vi.fn<() => Promise<string | undefined>>();
vi.mock("@/server/auth/cookies", () => ({ readSessionToken: () => readSessionToken() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string): never => {
    throw new RedirectSignal(url);
  },
  notFound: (): never => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { db } from "@/lib/db";
import { createSession } from "@/server/auth/session";
import * as actions from "@/server/enrollment/actions";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let student: { id: string };
let token: string;

beforeEach(async () => {
  await resetDb();
  readSessionToken.mockReset();
  revalidatePath.mockReset();
  student = await makeUser();
  token = await createSession(student.id);
  readSessionToken.mockImplementation(async () => token);
});

async function counts() {
  const [orders, enrollments] = await Promise.all([db.order.count(), db.enrollment.count()]);
  return { orders, enrollments };
}

describe("enroll action exports", () => {
  it("only exports async functions (a 'use server' file may export nothing else)", () => {
    const exported = Object.entries(actions);
    expect(exported.map(([n]) => n)).toEqual(["enrollAction"]);
    for (const [name, fn] of exported) {
      expect((fn as { constructor: { name: string } }).constructor.name, name).toBe("AsyncFunction");
    }
  });
});

describe("enrollAction", () => {
  it("rejects an anonymous visitor (redirect to /login) and creates nothing", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    readSessionToken.mockImplementation(async () => undefined);
    await expect(actions.enrollAction(course.id)).rejects.toMatchObject({ url: "/login" });
    expect(await counts()).toEqual({ orders: 0, enrollments: 0 });
  });

  it("rejects a garbage session token the same way", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    readSessionToken.mockImplementation(async () => "not-a-real-token");
    await expect(actions.enrollAction(course.id)).rejects.toBeInstanceOf(RedirectSignal);
    expect(await counts()).toEqual({ orders: 0, enrollments: 0 });
  });

  it("enrolls immediately in a free course", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    expect(await actions.enrollAction(course.id)).toEqual({ ok: true, status: "ENROLLED" });
    const enrollment = await db.enrollment.findFirstOrThrow({ where: { userId: student.id, courseId: course.id } });
    expect(enrollment.source).toBe("FREE");
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePath).toHaveBeenCalledWith("/courses/[slug]", "page");
  });

  it("creates one PENDING order for a paid course using the course's own price", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 1500 });
    expect(await actions.enrollAction(course.id)).toEqual({ ok: true, status: "PENDING_PAYMENT" });
    const orders = await db.order.findMany({ where: { userId: student.id } });
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ courseId: course.id, status: "PENDING", amountBdt: 1500 });
    expect(await db.enrollment.count()).toBe(0);
  });

  it("calling twice for a paid course still leaves exactly one order", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 700 });
    expect(await actions.enrollAction(course.id)).toEqual({ ok: true, status: "PENDING_PAYMENT" });
    expect(await actions.enrollAction(course.id)).toEqual({ ok: true, status: "PENDING_PAYMENT" });
    expect(await db.order.count({ where: { userId: student.id, courseId: course.id } })).toBe(1);
  });

  it("calling twice at once for a paid course still leaves exactly one order", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 700 });
    const results = await Promise.all([actions.enrollAction(course.id), actions.enrollAction(course.id)]);
    expect(results).toEqual([
      { ok: true, status: "PENDING_PAYMENT" },
      { ok: true, status: "PENDING_PAYMENT" },
    ]);
    expect(await db.order.count({ where: { userId: student.id, courseId: course.id } })).toBe(1);
  });

  it("refuses a DRAFT course with the COURSE_UNAVAILABLE message key and creates nothing", async () => {
    const draft = await makeCourse({ status: "DRAFT", priceBdt: 0 });
    expect(await actions.enrollAction(draft.id)).toEqual({ ok: false, error: "enroll.error.courseUnavailable" });
    expect(await counts()).toEqual({ orders: 0, enrollments: 0 });
  });

  it("refuses an unknown course id the same way", async () => {
    expect(await actions.enrollAction("does-not-exist")).toEqual({
      ok: false,
      error: "enroll.error.courseUnavailable",
    });
    expect(await counts()).toEqual({ orders: 0, enrollments: 0 });
  });

  it("an already-enrolled student gets ENROLLED and no new rows", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    await actions.enrollAction(course.id);
    const before = await counts();
    expect(await actions.enrollAction(course.id)).toEqual({ ok: true, status: "ENROLLED" });
    expect(await counts()).toEqual(before);
  });

  it("an already-enrolled student of a paid course gets ENROLLED and no new order", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 900 });
    await db.enrollment.create({ data: { userId: student.id, courseId: course.id, source: "ADMIN" } });
    expect(await actions.enrollAction(course.id)).toEqual({ ok: true, status: "ENROLLED" });
    expect(await db.order.count()).toBe(0);
  });

  it("rejects invalid ids without touching the database", async () => {
    for (const bad of ["", "x".repeat(65), undefined, 42, null, { id: "a" }]) {
      expect(await actions.enrollAction(bad as unknown as string)).toEqual({
        ok: false,
        error: "enroll.error.invalid",
      });
    }
    expect(await counts()).toEqual({ orders: 0, enrollments: 0 });
  });

  it("only ever acts for the signed-in user (the action has no user parameter)", async () => {
    const victim = await makeUser();
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    // Extra arguments, including another user's id, are ignored (the second one is only ever read as a coupon code).
    await (actions.enrollAction as (...a: unknown[]) => Promise<unknown>)(course.id, victim.id);
    expect(await db.enrollment.count({ where: { userId: victim.id } })).toBe(0);
    expect(await db.enrollment.count({ where: { userId: student.id, courseId: course.id } })).toBe(1);
    expect(actions.enrollAction.length).toBe(2);
  });

  it("returns a generic key for unexpected failures and logs only name + first line", async () => {
    const course = await makeCourse({ status: "PUBLISHED", priceBdt: 0 });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const boom = vi.spyOn(db, "$transaction").mockRejectedValueOnce(new Error("secret internals\nsecond line"));
    const res = await actions.enrollAction(course.id);
    boom.mockRestore();
    expect(res).toEqual({ ok: false, error: "error.generic" });
    const logged = spy.mock.calls.flat().join(" ");
    expect(logged).toContain("secret internals");
    expect(logged).not.toContain("second line");
    spy.mockRestore();
  });
});
