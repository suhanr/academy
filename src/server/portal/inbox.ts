import { db } from "@/lib/db";
import { ownSlot } from "@/server/classes/scope";

// What the trainer sent back to a student: it is news on the dashboard for a few weeks.
const NEWS_MS = 30 * 24 * 60 * 60 * 1000;
const since = (now: Date) => ({ gt: new Date(now.getTime() - NEWS_MS) });

export type AnsweredQuestion = { id: string; body: string; answer: string; answeredAt: Date; lessonId: string; lessonTitle: string; courseSlug: string; courseTitle: string };

export async function listAnswers(userId: string, now: Date = new Date(), limit = 3): Promise<AnsweredQuestion[]> {
  const rows = await db.lessonQuestion.findMany({
    where: { userId, answeredAt: since(now) },
    orderBy: [{ answeredAt: "desc" }, { id: "asc" }],
    take: limit,
    select: { id: true, body: true, answer: true, answeredAt: true, lesson: { select: { id: true, title: true, module: { select: { course: { select: { slug: true, title: true } } } } } } },
  });
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    answer: r.answer,
    answeredAt: r.answeredAt!,
    lessonId: r.lesson.id,
    lessonTitle: r.lesson.title,
    courseSlug: r.lesson.module.course.slug,
    courseTitle: r.lesson.module.course.title,
  }));
}

export type Feedback = { assignmentId: string; title: string; score: number; maxScore: number; feedback: string; gradedAt: Date };

export async function listFeedback(userId: string, now: Date = new Date(), limit = 2): Promise<Feedback[]> {
  const rows = await db.assignmentSubmission.findMany({
    where: { userId, status: "GRADED", gradedAt: since(now) },
    orderBy: [{ gradedAt: "desc" }, { id: "asc" }],
    take: limit,
    select: { score: true, feedback: true, gradedAt: true, assignment: { select: { id: true, title: true, maxScore: true } } },
  });
  return rows.map((r) => ({ assignmentId: r.assignment.id, title: r.assignment.title, score: r.score ?? 0, maxScore: r.assignment.maxScore, feedback: r.feedback, gradedAt: r.gradedAt! }));
}

export type OpenAssignment = { id: string; title: string; dueAt: Date | null };

/** The assignment without an answer that is due first. */
export async function nextOpenAssignment(userId: string): Promise<OpenAssignment | null> {
  return db.assignment.findFirst({
    where: { ...ownSlot(userId), submissions: { none: { userId } } },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, title: true, dueAt: true },
  });
}
