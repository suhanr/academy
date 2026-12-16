import type { Enrollment, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { normalizeEmail } from "@/server/auth/service";
import type { CourseCard } from "@/server/courses/catalog";
import { OrderError } from "@/server/payments/errors";

/**
 * Takes a row lock on the user for the rest of the transaction. Every code path
 * that creates an Enrollment or a PENDING order for a user locks the user first,
 * so those checks-then-writes are serialised per user. Lock order is always
 * user, then order; never the reverse (avoids deadlocks).
 * Returns false when the user does not exist.
 */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
  return rows.length > 0;
}

export async function isEnrolled(userId: string, courseId: string): Promise<boolean> {
  const row = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true },
  });
  return row !== null;
}

/**
 * Admin grants access without payment. Idempotent: an existing enrollment is
 * returned untouched (no second audit row). Works for DRAFT courses. A PENDING
 * order the user may have for the course is deliberately left alone; the admin
 * resolves it from the orders list (marking it paid later links it to this
 * enrollment instead of failing). Callers must check the admin role themselves.
 */
export async function enrollManually(email: string, courseId: string, actorId: string): Promise<Enrollment> {
  const user = await db.user.findUnique({ where: { email: normalizeEmail(email) }, select: { id: true } });
  if (!user) throw new OrderError("NOT_FOUND", "user not found");

  return db.$transaction(async (tx) => {
    if (!(await lockUser(tx, user.id))) throw new OrderError("NOT_FOUND", "user not found");
    const course = await tx.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new OrderError("NOT_FOUND", "course not found");

    const existing = await tx.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
    });
    if (existing) return existing;

    const enrollment = await tx.enrollment.create({
      data: { userId: user.id, courseId, source: "ADMIN" },
    });
    await recordAudit(
      {
        actorId,
        action: "enrollment.manual",
        entityType: "Enrollment",
        entityId: enrollment.id,
        meta: { userId: user.id, courseId },
      },
      tx,
    );
    return enrollment;
  });
}

/** The student's courses, newest enrollment first. Includes courses since unpublished. */
export async function listEnrollments(userId: string): Promise<Array<{ course: CourseCard; enrolledAt: Date }>> {
  const rows = await db.enrollment.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      createdAt: true,
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          priceBdt: true,
          thumbnailUrl: true,
          category: true,
          level: true,
          instructorName: true,
          coverTheme: true,
          isDemo: true,
          modules: { select: { lessons: { select: { durationSec: true } } } },
        },
      },
    },
  });
  return rows.map(({ createdAt, course: { modules, ...card } }) => ({
    enrolledAt: createdAt,
    course: {
      ...card,
      lessonCount: modules.reduce((sum, m) => sum + m.lessons.length, 0),
      totalDurationSec: modules.reduce((sum, m) => sum + m.lessons.reduce((s, l) => s + (l.durationSec ?? 0), 0), 0),
    },
  }));
}
