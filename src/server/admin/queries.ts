import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { countPendingSubmissions } from "@/server/portal/assignments";
import { dhakaDay } from "@/server/portal/time";
import { countUnseenEvents } from "@/server/security/events";
import { countOpenQuestions } from "@/server/study/questions";
import { countOpenReports } from "@/server/study/reports";
import { countOpenRequests } from "@/server/study/requests";

// Read-only queries for the admin pages. They take no actor and do NOT check
// roles: call them only after `requireAdmin()` (the admin layout does, and so
// does every page). Every query uses an explicit `select`, so password hashes,
// session tokens and other secrets can never leave this module.

export type CourseStatusValue = "DRAFT" | "PUBLISHED";
export type OrderStatusValue = "PENDING" | "PAID" | "CANCELLED";
export const ORDER_STATUSES: readonly OrderStatusValue[] = ["PENDING", "PAID", "CANCELLED"];

const DAY_MS = 86_400_000;

/** Rows on one page of the orders and students lists. */
export const PAGE_SIZE = 50;

/** "contains" search text; the LIKE wildcards are escaped so "%" and "_" search for themselves. */
function contains(q: string | undefined) {
  const text = (q ?? "").trim().slice(0, 100).replace(/[\\%_]/g, "\\$&");
  return text === "" ? null : { contains: text, mode: "insensitive" as const };
}

export type AdminTodo = { orders: number; grading: number; questions: number; reports: number; requests: number; alerts: number };

/** What is waiting for the trainer right now. */
export async function getAdminTodo(): Promise<AdminTodo> {
  const [orders, grading, questions, reports, requests, alerts] = await Promise.all([
    db.order.count({ where: { status: "PENDING" } }),
    countPendingSubmissions(),
    countOpenQuestions(),
    countOpenReports(),
    countOpenRequests(),
    countUnseenEvents(),
  ]);
  return { orders, grading, questions, reports, requests, alerts };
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
  paidAt: Date | null;
  amountBdt: number;
  discountBdt: number;
  couponCode: string | null;
  status: OrderStatusValue;
  gateway: string;
  userId: string;
  userEmail: string;
  userName: string;
  courseTitle: string;
};

const orderSelect = {
  id: true,
  createdAt: true,
  paidAt: true,
  amountBdt: true,
  discountBdt: true,
  status: true,
  gateway: true,
  userId: true,
  user: { select: { email: true, name: true } },
  course: { select: { title: true } },
  coupon: { select: { code: true } },
} as const;

function toOrder({ user, course, coupon, ...order }: Prisma.OrderGetPayload<{ select: typeof orderSelect }>): AdminOrderRow {
  return { ...order, couponCode: coupon?.code ?? null, userEmail: user.email, userName: user.name, courseTitle: course.title };
}

/** Newest first. `q` looks in the student's name and email, the course title and the coupon code. */
export async function listOrders({ status, q, page = 1 }: { status?: OrderStatusValue; q?: string; page?: number } = {}): Promise<{ rows: AdminOrderRow[]; total: number }> {
  const text = contains(q);
  const where: Prisma.OrderWhereInput = {
    ...(status ? { status } : {}),
    ...(text ? { OR: [{ user: { name: text } }, { user: { email: text } }, { course: { title: text } }, { coupon: { code: text } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.order.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: orderSelect }),
    db.order.count({ where }),
  ]);
  return { rows: rows.map(toOrder), total };
}

export type StudentCourse = { id: string; title: string; completed: number; total: number };
export type AdminStudentRow = {
  id: string;
  name: string;
  email: string;
  verified: boolean;
  createdAt: Date;
  /** The last sign-in or lesson; null when the student never came. */
  lastSeenAt: Date | null;
  courses: StudentCourse[];
};

const studentSelect = {
  id: true,
  name: true,
  email: true,
  emailVerifiedAt: true,
  createdAt: true,
  enrollments: {
    orderBy: { createdAt: "asc" },
    select: { course: { select: { id: true, title: true, modules: { select: { _count: { select: { lessons: true } } } } } } },
  },
} as const;

async function toStudents(users: Prisma.UserGetPayload<{ select: typeof studentSelect }>[]): Promise<AdminStudentRow[]> {
  const ids = users.map((u) => u.id);
  const where = { userId: { in: ids } };
  const [done, sessions, devices, progress] = await Promise.all([
    db.lessonProgress.findMany({ where: { ...where, completedAt: { not: null } }, select: { userId: true, lesson: { select: { module: { select: { courseId: true } } } } } }),
    db.session.groupBy({ by: ["userId"], where, _max: { createdAt: true } }),
    db.knownDevice.groupBy({ by: ["userId"], where, _max: { lastSeenAt: true } }),
    db.lessonProgress.groupBy({ by: ["userId"], where, _max: { updatedAt: true } }),
  ]);
  const completed = new Map<string, number>();
  for (const d of done) {
    const key = `${d.userId}/${d.lesson.module.courseId}`;
    completed.set(key, (completed.get(key) ?? 0) + 1);
  }
  const seen = new Map<string, Date>();
  const visits = [...sessions.map((s) => [s.userId, s._max.createdAt] as const), ...devices.map((d) => [d.userId, d._max.lastSeenAt] as const), ...progress.map((p) => [p.userId, p._max.updatedAt] as const)];
  for (const [id, at] of visits) if (at && at > (seen.get(id) ?? new Date(0))) seen.set(id, at);
  return users.map(({ emailVerifiedAt, enrollments, ...u }) => ({
    ...u,
    verified: emailVerifiedAt !== null,
    lastSeenAt: seen.get(u.id) ?? null,
    courses: enrollments.map(({ course }) => ({
      id: course.id,
      title: course.title,
      completed: completed.get(`${u.id}/${course.id}`) ?? 0,
      total: course.modules.reduce((sum, m) => sum + m._count.lessons, 0),
    })),
  }));
}

/** Role STUDENT only, newest first. `q` looks in the name and the email. */
export async function listStudents({ q, page = 1 }: { q?: string; page?: number } = {}): Promise<{ rows: AdminStudentRow[]; total: number }> {
  const text = contains(q);
  const where: Prisma.UserWhereInput = { role: "STUDENT", ...(text ? { OR: [{ name: text }, { email: text }] } : {}) };
  const [users, total] = await Promise.all([
    db.user.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: studentSelect }),
    db.user.count({ where }),
  ]);
  return { rows: await toStudents(users), total };
}

export type AdminStudentDetail = AdminStudentRow & { orders: AdminOrderRow[] };

/** Any account may be opened: the trainer's own test orders link here too. */
export async function getStudentForAdmin(id: string): Promise<AdminStudentDetail | null> {
  const user = await db.user.findUnique({ where: { id }, select: studentSelect });
  if (!user) return null;
  const [[student], orders] = await Promise.all([toStudents([user]), db.order.findMany({ where: { userId: id }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], select: orderSelect })]);
  return { ...student, orders: orders.map(toOrder) };
}

export type AdminTotals = { revenueBdt: number; students: number; courses: number; lessons: number };

export async function getAdminTotals(): Promise<AdminTotals> {
  const [revenue, students, courses, lessons] = await Promise.all([
    db.order.aggregate({ where: { status: "PAID" }, _sum: { amountBdt: true } }),
    db.user.count({ where: { role: "STUDENT" } }),
    db.course.count(),
    db.lesson.count(),
  ]);
  return { revenueBdt: revenue._sum.amountBdt ?? 0, students, courses, lessons };
}

export type WeekPoint = { start: Date; revenueBdt: number; students: number };

/**
 * Income and new student accounts per week, oldest first, ending with the running week. Weeks start
 * on Saturday in Bangladesh time; income counts PAID orders by the day they were paid. `start` is
 * that Saturday as a UTC-midnight date.
 */
export async function getWeeklyFigures(count = 8, now: Date = new Date()): Promise<WeekPoint[]> {
  const today = dhakaDay(now);
  const saturday = new Date(today.getTime() - ((today.getUTCDay() + 1) % 7) * DAY_MS);
  const first = new Date(saturday.getTime() - (count - 1) * 7 * DAY_MS);
  // Midnight in Dhaka (UTC+6) of the first Saturday, as an instant.
  const since = new Date(first.getTime() - DAY_MS / 4);
  const [paid, joined] = await Promise.all([
    db.order.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { paidAt: true, amountBdt: true } }),
    db.user.findMany({ where: { role: "STUDENT", createdAt: { gte: since } }, select: { createdAt: true } }),
  ]);
  const weeks = Array.from({ length: count }, (_, i) => ({ start: new Date(first.getTime() + i * 7 * DAY_MS), revenueBdt: 0, students: 0 }));
  const week = (at: Date) => weeks[Math.min(count - 1, Math.floor((dhakaDay(at).getTime() - first.getTime()) / (7 * DAY_MS)))];
  for (const o of paid) week(o.paidAt!).revenueBdt += o.amountBdt;
  for (const u of joined) week(u.createdAt).students += 1;
  return weeks;
}

export type TopCourse = { id: string; title: string; students: number; revenueBdt: number };

/** The courses with the most students; courses nobody is in are left out. */
export async function listTopCourses(limit = 5): Promise<TopCourse[]> {
  const top = await db.course.findMany({
    where: { enrollments: { some: {} } },
    orderBy: [{ enrollments: { _count: "desc" } }, { createdAt: "asc" }, { id: "asc" }],
    take: limit,
    select: { id: true, title: true, _count: { select: { enrollments: true } } },
  });
  const income = await db.order.groupBy({ by: ["courseId"], where: { status: "PAID", courseId: { in: top.map((c) => c.id) } }, _sum: { amountBdt: true } });
  const byCourse = new Map(income.map((r) => [r.courseId, r._sum.amountBdt ?? 0]));
  return top.map((c) => ({ id: c.id, title: c.title, students: c._count.enrollments, revenueBdt: byCourse.get(c.id) ?? 0 }));
}

export type LatestEnrollment = { id: string; createdAt: Date; source: "FREE" | "PAID" | "ADMIN"; studentId: string; studentName: string; courseTitle: string };

export async function listLatestEnrollments(limit = 6): Promise<LatestEnrollment[]> {
  const rows = await db.enrollment.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: limit,
    select: { id: true, createdAt: true, source: true, userId: true, user: { select: { name: true } }, course: { select: { title: true } } },
  });
  return rows.map(({ userId, user, course, ...r }) => ({ ...r, studentId: userId, studentName: user.name, courseTitle: course.title }));
}

export async function listCourseOptions(): Promise<Array<{ id: string; title: string; status: CourseStatusValue }>> {
  return db.course.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, title: true, status: true } });
}
