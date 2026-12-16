import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { listPendingOrders } from "@/server/enrollment/queries";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

beforeEach(resetDb);

async function order(userId: string, courseId: string, amountBdt: number, status: "PENDING" | "PAID" | "CANCELLED") {
  return db.order.create({ data: { userId, courseId, amountBdt, status, gateway: "manual" } });
}

describe("listPendingOrders", () => {
  it("returns only the user's PENDING orders, newest first, with exactly the expected keys", async () => {
    const me = await makeUser();
    const other = await makeUser();
    const a = await makeCourse({ status: "PUBLISHED", title: "Course A", priceBdt: 500 });
    const b = await makeCourse({ status: "PUBLISHED", title: "Course B", priceBdt: 900 });
    const c = await makeCourse({ status: "PUBLISHED", title: "Course C", priceBdt: 100 });
    const d = await makeCourse({ status: "PUBLISHED", title: "Course D", priceBdt: 100 });
    const first = await order(me.id, a.id, 500, "PENDING");
    const second = await order(me.id, b.id, 800, "PENDING");
    await order(me.id, c.id, 100, "PAID");
    await order(me.id, d.id, 100, "CANCELLED");
    await order(other.id, a.id, 500, "PENDING");

    const rows = await listPendingOrders(me.id);
    expect(rows.map((r) => r.orderId)).toEqual([second.id, first.id]);
    expect(Object.keys(rows[0]).sort()).toEqual(
      ["amountBdt", "courseSlug", "courseTitle", "createdAt", "orderId"].sort(),
    );
    expect(rows[0]).toMatchObject({ courseTitle: "Course B", courseSlug: b.slug, amountBdt: 800 });
    expect(rows[0].createdAt).toBeInstanceOf(Date);
  });

  it("is empty for a user with no pending orders or an unknown user", async () => {
    const me = await makeUser();
    expect(await listPendingOrders(me.id)).toEqual([]);
    expect(await listPendingOrders("nope")).toEqual([]);
  });
});
