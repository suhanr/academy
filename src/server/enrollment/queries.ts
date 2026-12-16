import { db } from "@/lib/db";

export type PendingOrder = {
  orderId: string;
  courseTitle: string;
  courseSlug: string;
  amountBdt: number;
  createdAt: Date;
};

/** The student's own PENDING orders (awaiting the trainer's payment confirmation), newest first. */
export async function listPendingOrders(userId: string): Promise<PendingOrder[]> {
  const rows = await db.order.findMany({
    where: { userId, status: "PENDING" },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      amountBdt: true,
      createdAt: true,
      course: { select: { title: true, slug: true } },
    },
  });
  return rows.map((r) => ({
    orderId: r.id,
    courseTitle: r.course.title,
    courseSlug: r.course.slug,
    amountBdt: r.amountBdt,
    createdAt: r.createdAt,
  }));
}
