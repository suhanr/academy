import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { LearnError } from "./errors";
import { requireCourseAccess, type Viewer } from "./access";

/** The meeting link is revealed this long before the start (so students can test their setup). */
export const JOIN_WINDOW_BEFORE_MS = 15 * 60 * 1000;
/** Students may cancel their seat until this long before the start. */
export const CANCEL_CUTOFF_MS = 60 * 60 * 1000;

const meetingUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => {
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  });

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  startsAt: z.date(),
  durationMin: z.number().int().min(5).max(480),
  capacity: z.number().int().min(1).max(1000),
  meetingUrl,
  /** The lesson the class belongs to (its LIVE block), when there is one. */
  lessonId: z.string().min(1).max(64).optional(),
});

export type LiveSessionInput = z.input<typeof createSchema>;

export async function createLiveSession(courseId: string, input: LiveSessionInput, actorId: string): Promise<string> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success || Number.isNaN(parsed.data.startsAt.getTime())) throw new LearnError("INVALID_INPUT", "live session");
  const data = parsed.data;
  return db.$transaction(async (tx) => {
    const course = await tx.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new LearnError("NOT_FOUND", "course not found");
    if (data.lessonId && !(await tx.lesson.findFirst({ where: { id: data.lessonId, module: { courseId } }, select: { id: true } }))) {
      throw new LearnError("NOT_FOUND", "lesson not found");
    }
    const created = await tx.liveSession.create({
      data: {
        courseId,
        lessonId: data.lessonId ?? null,
        title: data.title,
        description: data.description || null,
        startsAt: data.startsAt,
        durationMin: data.durationMin,
        capacity: data.capacity,
        meetingUrl: data.meetingUrl,
      },
      select: { id: true },
    });
    await recordAudit(
      { actorId, action: "live.create", entityType: "LiveSession", entityId: created.id, meta: { courseId } },
      tx,
    );
    return created.id;
  });
}

/** Changes the time, link or size of a planned class; students keep their seats. */
export async function updateLiveSession(sessionId: string, input: Omit<LiveSessionInput, "lessonId" | "description">, actorId: string): Promise<void> {
  const parsed = createSchema.omit({ lessonId: true, description: true }).safeParse(input);
  if (!parsed.success || Number.isNaN(parsed.data.startsAt.getTime())) throw new LearnError("INVALID_INPUT", "live session");
  await db.$transaction(async (tx) => {
    const { count } = await tx.liveSession.updateMany({ where: { id: sessionId, status: "SCHEDULED" }, data: parsed.data });
    if (count === 0) throw new LearnError("NOT_FOUND", "live session not found");
    await recordAudit({ actorId, action: "live.update", entityType: "LiveSession", entityId: sessionId }, tx);
  });
}

export async function cancelLiveSession(sessionId: string, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const session = await tx.liveSession.findUnique({ where: { id: sessionId }, select: { id: true } });
    if (!session) throw new LearnError("NOT_FOUND", "live session not found");
    await tx.liveSession.update({ where: { id: sessionId }, data: { status: "CANCELLED" } });
    await recordAudit({ actorId, action: "live.cancel", entityType: "LiveSession", entityId: sessionId }, tx);
  });
}

export type AdminLiveRow = {
  id: string;
  title: string;
  startsAt: Date;
  durationMin: number;
  capacity: number;
  status: "SCHEDULED" | "CANCELLED";
  meetingUrl: string;
  booked: number;
  attendees: Array<{ name: string; email: string }>;
};

export async function listLiveSessionsForCourse(courseId: string): Promise<AdminLiveRow[]> {
  const rows = await db.liveSession.findMany({
    where: { courseId },
    orderBy: [{ startsAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      startsAt: true,
      durationMin: true,
      capacity: true,
      status: true,
      meetingUrl: true,
      bookings: { orderBy: { createdAt: "asc" }, select: { user: { select: { name: true, email: true } } } },
    },
  });
  return rows.map(({ bookings, ...r }) => ({
    ...r,
    booked: bookings.length,
    attendees: bookings.map((b) => b.user),
  }));
}

export type StudentLiveRow = {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string | null;
  startsAt: Date;
  durationMin: number;
  seatsLeft: number;
  booked: boolean;
  cancelled: boolean;
  /** Only for a booked student, inside the join window. */
  joinUrl: string | null;
  canCancel: boolean;
};

async function liveRows(where: Prisma.LiveSessionWhereInput, userId: string, now: Date): Promise<StudentLiveRow[]> {
  const rows = await db.liveSession.findMany({
    where,
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      courseId: true,
      title: true,
      description: true,
      startsAt: true,
      durationMin: true,
      capacity: true,
      status: true,
      meetingUrl: true,
      course: { select: { title: true } },
      bookings: { select: { userId: true } },
    },
  });
  return rows
    .filter((r) => endOf(r) >= now.getTime())
    .map((r) => {
      const booked = r.bookings.some((b) => b.userId === userId);
      const cancelled = r.status === "CANCELLED";
      const start = r.startsAt.getTime();
      const inWindow = now.getTime() >= start - JOIN_WINDOW_BEFORE_MS;
      return {
        id: r.id,
        courseId: r.courseId,
        courseTitle: r.course.title,
        title: r.title,
        description: r.description,
        startsAt: r.startsAt,
        durationMin: r.durationMin,
        seatsLeft: Math.max(0, r.capacity - r.bookings.length),
        booked,
        cancelled,
        joinUrl: booked && !cancelled && inWindow ? r.meetingUrl : null,
        canCancel: booked && !cancelled && now.getTime() <= start - CANCEL_CUTOFF_MS,
      };
    });
}

/** Upcoming and running sessions of the courses the student is enrolled in. */
export async function listLiveSessionsForStudent(userId: string, now: Date = new Date()): Promise<StudentLiveRow[]> {
  return liveRows({ course: { enrollments: { some: { userId } } } }, userId, now);
}

/** Upcoming and running sessions that belong to one lesson. Callers must have checked access. */
export async function listLessonLive(userId: string, lessonId: string, now: Date = new Date()): Promise<StudentLiveRow[]> {
  return liveRows({ lessonId }, userId, now);
}

const endOf = (s: { startsAt: Date; durationMin: number }) => s.startsAt.getTime() + s.durationMin * 60_000;

export async function bookLiveSession(viewer: Viewer, sessionId: string, now: Date = new Date()): Promise<void> {
  if (typeof sessionId !== "string" || sessionId === "" || sessionId.length > 64) throw new LearnError("NOT_FOUND", "session");
  try {
    await db.$transaction(async (tx) => {
      // Lock the session row so concurrent bookings queue up and the capacity check is exact.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "LiveSession" WHERE id = ${sessionId} FOR UPDATE`;
      if (locked.length === 0) throw new LearnError("NOT_FOUND", "session");
      const session = await tx.liveSession.findUniqueOrThrow({
        where: { id: sessionId },
        select: { courseId: true, status: true, startsAt: true, durationMin: true, capacity: true },
      });
      await requireCourseAccess(viewer, session.courseId);
      // Whoever comes late may still take a free seat, for as long as the class is listed.
      if (session.status !== "SCHEDULED" || endOf(session) < now.getTime()) {
        throw new LearnError("SESSION_CLOSED", "session closed");
      }
      const existing = await tx.liveBooking.findUnique({
        where: { sessionId_userId: { sessionId, userId: viewer.id } },
        select: { id: true },
      });
      if (existing) throw new LearnError("ALREADY_BOOKED", "already booked");
      const taken = await tx.liveBooking.count({ where: { sessionId } });
      if (taken >= session.capacity) throw new LearnError("SESSION_FULL", "session full");
      await tx.liveBooking.create({ data: { sessionId, userId: viewer.id } });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new LearnError("ALREADY_BOOKED", "already booked");
    }
    throw e;
  }
}

export async function cancelBooking(userId: string, sessionId: string, now: Date = new Date()): Promise<void> {
  if (typeof sessionId !== "string" || sessionId === "" || sessionId.length > 64) throw new LearnError("NOT_FOUND", "session");
  const booking = await db.liveBooking.findUnique({
    where: { sessionId_userId: { sessionId, userId } },
    select: { id: true, session: { select: { startsAt: true } } },
  });
  if (!booking) throw new LearnError("NOT_FOUND", "booking");
  if (now.getTime() > booking.session.startsAt.getTime() - CANCEL_CUTOFF_MS) throw new LearnError("SESSION_CLOSED", "too late");
  await db.liveBooking.delete({ where: { id: booking.id } });
}
