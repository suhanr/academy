import { db } from "@/lib/db";
import { ownSlot } from "@/server/classes/scope";
import { progressByCourse } from "@/server/learning/progress";

/** Assignments in the student's courses that have no answer yet (the sidebar badge). */
export async function countOpenAssignments(userId: string): Promise<number> {
  return db.assignment.count({
    where: { ...ownSlot(userId), submissions: { none: { userId } } },
  });
}

export type StudentOrder = {
  id: string;
  courseTitle: string;
  amountBdt: number;
  discountBdt: number;
  couponCode: string | null;
  status: "PENDING" | "PAID" | "CANCELLED";
  createdAt: Date;
  paidAt: Date | null;
};

export async function listStudentOrders(userId: string): Promise<StudentOrder[]> {
  const rows = await db.order.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      amountBdt: true,
      discountBdt: true,
      status: true,
      createdAt: true,
      paidAt: true,
      course: { select: { title: true } },
      coupon: { select: { code: true } },
    },
  });
  return rows.map(({ course, coupon, ...r }) => ({ ...r, courseTitle: course.title, couponCode: coupon?.code ?? null }));
}

export type CourseCertificate = { courseId: string; slug: string; title: string; completed: number; total: number; code: string | null; issuedAt: Date | null };

/**
 * Every course of the student with the lessons done and the certificate, if one was given. A
 * certificate stays valid when the trainer adds lessons later, so it is listed on its own.
 */
export async function listCertificates(userId: string): Promise<CourseCertificate[]> {
  const [enrollments, given] = await Promise.all([
    db.enrollment.findMany({ where: { userId, course: { kind: "VIDEO" } }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], select: { course: { select: { id: true, slug: true, title: true } } } }),
    db.certificate.findMany({ where: { userId }, select: { courseId: true, code: true, issuedAt: true } }),
  ]);
  const progress = await progressByCourse(userId, enrollments.map((e) => e.course.id));
  return enrollments.map(({ course }) => {
    const certificate = given.find((c) => c.courseId === course.id);
    const p = progress.get(course.id);
    return { courseId: course.id, slug: course.slug, title: course.title, completed: p?.completed ?? 0, total: p?.total ?? 0, code: certificate?.code ?? null, issuedAt: certificate?.issuedAt ?? null };
  });
}
