import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { requireLessonAccess, type Viewer } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";

export const REPORT_LIMITS = { maxLength: 1500, perDay: 10 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A student tells the trainer about a mistake in a lesson. Capped per student per day. */
export async function reportLesson(viewer: Viewer, lessonId: string, message: unknown, now: Date = new Date()): Promise<void> {
  const text = typeof message === "string" ? message.trim() : "";
  if (text === "" || text.length > REPORT_LIMITS.maxLength) throw new LearnError("INVALID_INPUT");
  await requireLessonAccess(viewer, lessonId);
  const recent = await db.lessonReport.count({ where: { userId: viewer.id, createdAt: { gt: new Date(now.getTime() - DAY_MS) } } });
  if (recent >= REPORT_LIMITS.perDay) throw new LearnError("TOO_MANY");
  await db.lessonReport.create({ data: { userId: viewer.id, lessonId, message: text } });
}

export type AdminReportRow = {
  id: string;
  message: string;
  status: "OPEN" | "RESOLVED";
  createdAt: Date;
  student: { name: string; email: string };
  lesson: { id: string; title: string; courseId: string; courseTitle: string };
};

/** Open reports first (oldest first, they have waited longest), then recently resolved ones. */
export async function listReports(limit = 200): Promise<AdminReportRow[]> {
  const rows = await db.lessonReport.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: limit,
    select: {
      id: true,
      message: true,
      status: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
      lesson: { select: { id: true, title: true, module: { select: { course: { select: { id: true, title: true } } } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    message: r.message,
    status: r.status,
    createdAt: r.createdAt,
    student: r.user,
    lesson: { id: r.lesson.id, title: r.lesson.title, courseId: r.lesson.module.course.id, courseTitle: r.lesson.module.course.title },
  }));
}

export async function countOpenReports(): Promise<number> {
  return db.lessonReport.count({ where: { status: "OPEN" } });
}

export async function resolveReport(id: string, actorId: string): Promise<void> {
  const { count } = await db.lessonReport.updateMany({ where: { id, status: "OPEN" }, data: { status: "RESOLVED", resolvedAt: new Date() } });
  if (count === 0) throw new LearnError("NOT_FOUND", "report not found");
  await recordAudit({ actorId, action: "report.resolve", entityType: "LessonReport", entityId: id });
}

export async function deleteReport(id: string, actorId: string): Promise<void> {
  const { count } = await db.lessonReport.deleteMany({ where: { id } });
  if (count > 0) await recordAudit({ actorId, action: "report.delete", entityType: "LessonReport", entityId: id });
}
