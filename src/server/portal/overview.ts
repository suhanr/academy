import { db } from "@/lib/db";
import { lastSevenDays, learningStreak, type DayTotal } from "./time";

export type StudentOverview = {
  enrolled: number;
  lessonsDone: number;
  /** Average of the best score on each quiz taken, or null before the first quiz. */
  quizAverage: number | null;
  graded: number;
  certificates: number;
  streak: number;
  week: DayTotal[];
};

export async function getStudentOverview(userId: string, now: Date = new Date()): Promise<StudentOverview> {
  const [enrolled, lessonsDone, bestScores, graded, certificates, streak, week] = await Promise.all([
    db.enrollment.count({ where: { userId } }),
    db.lessonProgress.count({ where: { userId, completedAt: { not: null } } }),
    db.quizAttempt.groupBy({ by: ["quizId"], where: { userId }, _max: { scorePercent: true } }),
    db.assignmentSubmission.count({ where: { userId, status: "GRADED" } }),
    db.certificate.count({ where: { userId } }),
    learningStreak(userId, now),
    lastSevenDays(userId, now),
  ]);
  const scores = bestScores.map((b) => b._max.scorePercent ?? 0);
  return {
    enrolled,
    lessonsDone,
    quizAverage: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    graded,
    certificates,
    streak,
    week,
  };
}

/** Assignments in the student's courses that have no answer yet (the sidebar badge). */
export async function countOpenAssignments(userId: string): Promise<number> {
  return db.assignment.count({
    where: { course: { enrollments: { some: { userId } } }, submissions: { none: { userId } } },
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
