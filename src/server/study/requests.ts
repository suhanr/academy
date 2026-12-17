import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { LearnError } from "@/server/learning/errors";

export const REQUEST_STATUSES = ["OPEN", "PLANNED", "DONE", "DECLINED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_LIMITS = { title: 150, details: 2000, openPerUser: 5 } as const;

const requestSchema = z.object({
  title: z.string().trim().min(3).max(REQUEST_LIMITS.title),
  details: z.string().trim().max(REQUEST_LIMITS.details).default(""),
});

/** A student asks for a course that does not exist yet. At most a few open requests each. */
export async function createCourseRequest(userId: string, input: { title: unknown; details?: unknown }): Promise<void> {
  const parsed = requestSchema.safeParse({ title: input.title, details: input.details ?? "" });
  if (!parsed.success) throw new LearnError("INVALID_INPUT");
  const open = await db.courseRequest.count({ where: { userId, status: "OPEN" } });
  if (open >= REQUEST_LIMITS.openPerUser) throw new LearnError("TOO_MANY");
  await db.courseRequest.create({ data: { userId, ...parsed.data } });
}

export type StudentRequestRow = { id: string; title: string; status: RequestStatus; createdAt: Date };

export async function listRequestsForStudent(userId: string): Promise<StudentRequestRow[]> {
  return db.courseRequest.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: { id: true, title: true, status: true, createdAt: true },
  });
}

export type AdminRequestRow = StudentRequestRow & { details: string; student: { name: string; email: string } };

export async function listRequestsForAdmin(limit = 300): Promise<AdminRequestRow[]> {
  const rows = await db.courseRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: limit,
    select: { id: true, title: true, details: true, status: true, createdAt: true, user: { select: { name: true, email: true } } },
  });
  return rows.map(({ user, ...r }) => ({ ...r, student: user }));
}

export async function countOpenRequests(): Promise<number> {
  return db.courseRequest.count({ where: { status: "OPEN" } });
}

export async function setRequestStatus(id: string, status: unknown, actorId: string): Promise<void> {
  if (!REQUEST_STATUSES.includes(status as RequestStatus)) throw new LearnError("INVALID_INPUT");
  const { count } = await db.courseRequest.updateMany({ where: { id }, data: { status: status as RequestStatus } });
  if (count === 0) throw new LearnError("NOT_FOUND", "request not found");
  await recordAudit({ actorId, action: "courseRequest.status", entityType: "CourseRequest", entityId: id, meta: { status } });
}

export async function deleteRequest(id: string, actorId: string): Promise<void> {
  const { count } = await db.courseRequest.deleteMany({ where: { id } });
  if (count > 0) await recordAudit({ actorId, action: "courseRequest.delete", entityType: "CourseRequest", entityId: id });
}
