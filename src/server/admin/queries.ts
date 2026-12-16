import { db } from "@/lib/db";

// Read-only queries for the admin pages. They take no actor and do NOT check
// roles: call them only after `requireAdmin()` (the admin layout does, and so
// does every page). Every query uses an explicit `select`, so password hashes,
// session tokens and other secrets can never leave this module.

export type CourseStatusValue = "DRAFT" | "PUBLISHED";
export type OrderStatusValue = "PENDING" | "PAID" | "CANCELLED";
export const ORDER_STATUSES: readonly OrderStatusValue[] = ["PENDING", "PAID", "CANCELLED"];

const MAX_ORDERS = 200;
const MAX_STUDENTS = 500;

export type AdminStats = { courses: number; publishedCourses: number; students: number; pendingOrders: number };

export async function getAdminStats(): Promise<AdminStats> {
  const [courses, publishedCourses, students, pendingOrders] = await Promise.all([
    db.course.count(),
    db.course.count({ where: { status: "PUBLISHED" } }),
    db.user.count({ where: { role: "STUDENT" } }),
    db.order.count({ where: { status: "PENDING" } }),
  ]);
  return { courses, publishedCourses, students, pendingOrders };
}

export type AdminCourseRow = {
  id: string;
  slug: string;
  title: string;
  status: CourseStatusValue;
  priceBdt: number;
  lessonCount: number;
  enrollmentCount: number;
};

export async function listAdminCourses(): Promise<AdminCourseRow[]> {
  const rows = await db.course.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      priceBdt: true,
      _count: { select: { enrollments: true } },
      modules: { select: { _count: { select: { lessons: true } } } },
    },
  });
  return rows.map(({ modules, _count, ...course }) => ({
    ...course,
    lessonCount: modules.reduce((sum, m) => sum + m._count.lessons, 0),
    enrollmentCount: _count.enrollments,
  }));
}

export type CourseForEdit = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  priceBdt: number;
  thumbnailUrl: string | null;
  category: string;
  level: string;
  instructorName: string;
  instructorTitle: string;
  instructorBio: string;
  instructorImage: string;
  outcomes: string;
  requirements: string;
  coverTheme: number;
  status: CourseStatusValue;
  createdAt: Date;
  updatedAt: Date;
  modules: Array<{
    id: string;
    title: string;
    position: number;
    lessons: Array<{
      id: string;
      title: string;
      description: string | null;
      durationSec: number | null;
      position: number;
      hasVideo: boolean;
      hasQuiz: boolean;
    }>;
  }>;
};

const byPositionThenId = [{ position: "asc" }, { id: "asc" }] as const;

export async function getCourseForEdit(id: string): Promise<CourseForEdit | null> {
  if (typeof id !== "string" || id === "") return null;
  const course = await db.course.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      description: true,
      priceBdt: true,
      thumbnailUrl: true,
      category: true,
      level: true,
      instructorName: true,
      instructorTitle: true,
      instructorBio: true,
      instructorImage: true,
      outcomes: true,
      requirements: true,
      coverTheme: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      modules: {
        orderBy: [...byPositionThenId],
        select: {
          id: true,
          title: true,
          position: true,
          lessons: {
            orderBy: [...byPositionThenId],
            select: {
              id: true,
              title: true,
              description: true,
              durationSec: true,
              position: true,
              video: { select: { id: true } },
              quiz: { select: { id: true } },
            },
          },
        },
      },
    },
  });
  if (!course) return null;
  return {
    ...course,
    modules: course.modules.map((m) => ({
      ...m,
      lessons: m.lessons.map(({ video, quiz, ...l }) => ({ ...l, hasVideo: video !== null, hasQuiz: quiz !== null })),
    })),
  };
}

export type AdminOrderRow = {
  id: string;
  createdAt: Date;
  amountBdt: number;
  status: OrderStatusValue;
  gateway: string;
  userEmail: string;
  userName: string;
  courseTitle: string;
};

/** Newest first, at most 200 rows. */
export async function listOrders(status?: OrderStatusValue): Promise<AdminOrderRow[]> {
  const rows = await db.order.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: MAX_ORDERS,
    select: {
      id: true,
      createdAt: true,
      amountBdt: true,
      status: true,
      gateway: true,
      user: { select: { email: true, name: true } },
      course: { select: { title: true } },
    },
  });
  return rows.map(({ user, course, ...order }) => ({
    ...order,
    userEmail: user.email,
    userName: user.name,
    courseTitle: course.title,
  }));
}

export type AdminStudentRow = {
  id: string;
  name: string;
  email: string;
  verified: boolean;
  createdAt: Date;
  enrollmentCount: number;
};

/** Role STUDENT only, newest first, at most 500 rows. */
export async function listStudents(): Promise<AdminStudentRow[]> {
  const rows = await db.user.findMany({
    where: { role: "STUDENT" },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: MAX_STUDENTS,
    select: {
      id: true,
      name: true,
      email: true,
      emailVerifiedAt: true,
      createdAt: true,
      _count: { select: { enrollments: true } },
    },
  });
  return rows.map(({ emailVerifiedAt, _count, ...student }) => ({
    ...student,
    verified: emailVerifiedAt !== null,
    enrollmentCount: _count.enrollments,
  }));
}

export type MonthPoint = { month: Date; revenueBdt: number; enrollments: number };
export type AdminOverview = {
  revenueBdt: number;
  students: number;
  courses: number;
  lessons: number;
  pendingOrders: number;
  pendingGrading: number;
  months: MonthPoint[];
};

/**
 * Figures for the admin overview. Months are calendar months in Bangladesh time, oldest first,
 * ending with the current month; revenue counts PAID orders by the day they were paid.
 */
export async function getAdminOverview(monthCount = 6, now: Date = new Date()): Promise<AdminOverview> {
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const firstMonth = new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth() - (monthCount - 1), 1));
  // Start of that month in Dhaka, as an instant.
  const since = new Date(firstMonth.getTime() - 6 * 60 * 60 * 1000);
  const [revenue, students, courses, lessons, pendingOrders, pendingGrading, revRows, enrolRows] = await Promise.all([
    db.order.aggregate({ where: { status: "PAID" }, _sum: { amountBdt: true } }),
    db.user.count({ where: { role: "STUDENT" } }),
    db.course.count(),
    db.lesson.count(),
    db.order.count({ where: { status: "PENDING" } }),
    db.assignmentSubmission.count({ where: { status: "SUBMITTED" } }),
    db.$queryRaw<{ m: Date; total: bigint }[]>`
      SELECT date_trunc('month', ("paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka') AS m, COALESCE(SUM("amountBdt"), 0)::bigint AS total
      FROM "Order" WHERE status = 'PAID' AND "paidAt" >= ${since} GROUP BY 1`,
    db.$queryRaw<{ m: Date; total: bigint }[]>`
      SELECT date_trunc('month', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka') AS m, COUNT(*)::bigint AS total
      FROM "Enrollment" WHERE "createdAt" >= ${since} GROUP BY 1`,
  ]);
  const key = (d: Date) => `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
  const rev = new Map(revRows.map((r) => [key(new Date(r.m)), Number(r.total)]));
  const enr = new Map(enrolRows.map((r) => [key(new Date(r.m)), Number(r.total)]));
  const months = Array.from({ length: monthCount }, (_, i) => {
    const month = new Date(Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + i, 1));
    return { month, revenueBdt: rev.get(key(month)) ?? 0, enrollments: enr.get(key(month)) ?? 0 };
  });
  return { revenueBdt: revenue._sum.amountBdt ?? 0, students, courses, lessons, pendingOrders, pendingGrading, months };
}

export async function listCourseOptions(): Promise<Array<{ id: string; title: string; status: CourseStatusValue }>> {
  return db.course.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, title: true, status: true } });
}
