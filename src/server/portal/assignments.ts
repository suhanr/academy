import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { requireCourseAccess, type Viewer } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";

const assignmentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  instructions: z.string().trim().max(10_000),
  maxScore: z.number().int().min(1).max(1000),
  dueAt: z.date().nullable(),
});
export type AssignmentInput = z.input<typeof assignmentSchema>;

export async function createAssignment(courseId: string, input: AssignmentInput, actorId: string): Promise<string> {
  const data = assignmentSchema.safeParse(input);
  if (!data.success) throw new LearnError("INVALID_INPUT");
  const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true } });
  if (!course) throw new LearnError("NOT_FOUND", "course not found");
  const row = await db.assignment.create({ data: { ...data.data, courseId } });
  await recordAudit({ actorId, action: "assignment.create", entityType: "Assignment", entityId: row.id, meta: { courseId } });
  return row.id;
}

export async function deleteAssignment(id: string, actorId: string): Promise<void> {
  const { count } = await db.assignment.deleteMany({ where: { id } });
  if (count > 0) await recordAudit({ actorId, action: "assignment.delete", entityType: "Assignment", entityId: id });
}

export type AdminAssignmentRow = {
  id: string;
  title: string;
  courseTitle: string;
  maxScore: number;
  dueAt: Date | null;
  submitted: number;
  pending: number;
};

export async function listAssignmentsForAdmin(): Promise<AdminAssignmentRow[]> {
  const rows = await db.assignment.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      maxScore: true,
      dueAt: true,
      course: { select: { title: true } },
      submissions: { select: { status: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    courseTitle: r.course.title,
    maxScore: r.maxScore,
    dueAt: r.dueAt,
    submitted: r.submissions.length,
    pending: r.submissions.filter((s) => s.status === "SUBMITTED").length,
  }));
}

export type AdminSubmissionRow = {
  id: string;
  body: string;
  status: "SUBMITTED" | "GRADED";
  score: number | null;
  feedback: string;
  submittedAt: Date;
  student: { name: string; email: string };
  assignment: { title: string; instructions: string; maxScore: number; courseTitle: string };
};

const submissionSelect = {
  id: true,
  body: true,
  status: true,
  score: true,
  feedback: true,
  submittedAt: true,
  user: { select: { name: true, email: true } },
  assignment: { select: { title: true, instructions: true, maxScore: true, course: { select: { title: true } } } },
} as const;

function toSubmission({ user, assignment: { course, ...assignment }, ...r }: Prisma.AssignmentSubmissionGetPayload<{ select: typeof submissionSelect }>): AdminSubmissionRow {
  return { ...r, student: user, assignment: { ...assignment, courseTitle: course.title } };
}

/** Waiting answers oldest first (they have waited longest), marked ones newest first. */
export async function listSubmissions(status?: "SUBMITTED" | "GRADED", limit = 200): Promise<AdminSubmissionRow[]> {
  const rows = await db.assignmentSubmission.findMany({
    where: status ? { status } : {},
    orderBy: [status === "GRADED" ? { gradedAt: "desc" } : { submittedAt: "asc" }, { id: "asc" }],
    take: limit,
    select: submissionSelect,
  });
  return rows.map(toSubmission);
}

export async function getSubmission(id: string): Promise<AdminSubmissionRow | null> {
  const row = await db.assignmentSubmission.findUnique({ where: { id }, select: submissionSelect });
  return row && toSubmission(row);
}

export async function countPendingSubmissions(): Promise<number> {
  return db.assignmentSubmission.count({ where: { status: "SUBMITTED" } });
}

/** Grades (or re-grades) a submission. The score must lie between 0 and the assignment's maximum. */
export async function gradeSubmission(id: string, score: number, feedback: string, actorId: string): Promise<void> {
  const sub = await db.assignmentSubmission.findUnique({ where: { id }, select: { id: true, assignment: { select: { maxScore: true } } } });
  if (!sub) throw new LearnError("NOT_FOUND", "submission not found");
  if (!Number.isInteger(score) || score < 0 || score > sub.assignment.maxScore || feedback.length > 5000) throw new LearnError("INVALID_INPUT");
  await db.assignmentSubmission.update({ where: { id }, data: { status: "GRADED", score, feedback: feedback.trim(), gradedAt: new Date() } });
  await recordAudit({ actorId, action: "submission.grade", entityType: "AssignmentSubmission", entityId: id, meta: { score } });
}

export type StudentAssignment = {
  id: string;
  title: string;
  instructions: string;
  maxScore: number;
  dueAt: Date | null;
  courseTitle: string;
  submission: { body: string; status: "SUBMITTED" | "GRADED"; score: number | null; feedback: string; submittedAt: Date } | null;
};

/** Assignments of every course the student is enrolled in, soonest due first. */
export async function listAssignmentsForStudent(userId: string): Promise<StudentAssignment[]> {
  const rows = await db.assignment.findMany({
    where: { course: { enrollments: { some: { userId } } } },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      instructions: true,
      maxScore: true,
      dueAt: true,
      course: { select: { title: true } },
      submissions: { where: { userId }, select: { body: true, status: true, score: true, feedback: true, submittedAt: true } },
    },
  });
  return rows.map(({ course, submissions, ...r }) => ({ ...r, courseTitle: course.title, submission: submissions[0] ?? null }));
}

/** Saves the student's answer. Allowed until it has been graded; late answers are accepted. */
export async function submitAssignment(viewer: Viewer, assignmentId: string, body: string): Promise<void> {
  const text = typeof body === "string" ? body.trim() : "";
  if (text.length === 0 || text.length > 20_000) throw new LearnError("INVALID_INPUT");
  const assignment = await db.assignment.findUnique({ where: { id: assignmentId }, select: { id: true, courseId: true } });
  if (!assignment) throw new LearnError("NOT_FOUND", "assignment not found");
  await requireCourseAccess(viewer, assignment.courseId);
  const existing = await db.assignmentSubmission.findUnique({
    where: { assignmentId_userId: { assignmentId, userId: viewer.id } },
    select: { status: true },
  });
  if (existing?.status === "GRADED") throw new LearnError("ALREADY_GRADED");
  await db.assignmentSubmission.upsert({
    where: { assignmentId_userId: { assignmentId, userId: viewer.id } },
    create: { assignmentId, userId: viewer.id, body: text },
    update: { body: text, submittedAt: new Date() },
  });
}
