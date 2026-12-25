import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { requireLessonAccess, type Viewer } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";

export const QUESTION_LIMITS = { body: 1500, answer: 5000, perDay: 20 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const bodySchema = z.string().trim().min(1).max(QUESTION_LIMITS.body);
const answerSchema = z.string().trim().min(1).max(QUESTION_LIMITS.answer);
/** Whole seconds into the video; anything that makes no sense just means "no place given". */
const placeSchema = z.number().min(0).max(24 * 60 * 60).transform(Math.floor).nullable().catch(null);

/** A student asks the trainer about a lesson. Capped per student per day. */
export async function askQuestion(viewer: Viewer, lessonId: string, input: { body: unknown; positionSec: unknown }, now: Date = new Date()): Promise<void> {
  const body = bodySchema.safeParse(input.body);
  if (!body.success) throw new LearnError("INVALID_INPUT");
  await requireLessonAccess(viewer, lessonId);
  const recent = await db.lessonQuestion.count({ where: { userId: viewer.id, createdAt: { gt: new Date(now.getTime() - DAY_MS) } } });
  if (recent >= QUESTION_LIMITS.perDay) throw new LearnError("TOO_MANY");
  await db.lessonQuestion.create({ data: { userId: viewer.id, lessonId, body: body.data, positionSec: placeSchema.parse(input.positionSec) } });
}

export type LessonQuestionRow = { id: string; body: string; positionSec: number | null; answer: string; answeredAt: Date | null; createdAt: Date };

/** The student's own questions on a lesson, newest first. */
export async function listLessonQuestions(userId: string, lessonId: string): Promise<LessonQuestionRow[]> {
  return db.lessonQuestion.findMany({
    where: { userId, lessonId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, body: true, positionSec: true, answer: true, answeredAt: true, createdAt: true },
  });
}

export type AnsweredQuestion = {
  id: string;
  lessonId: string;
  lessonTitle: string;
  courseSlug: string;
  body: string;
  answer: string;
  answeredAt: Date;
};

const lessonSelect = { select: { id: true, title: true, module: { select: { course: { select: { id: true, slug: true, title: true } } } } } } as const;

/** The latest answer in a course while it is still news, for the message in the classroom. */
export async function freshAnswer(userId: string, courseId: string, now: Date = new Date()): Promise<AnsweredQuestion | null> {
  const row = await db.lessonQuestion.findFirst({
    where: { userId, answeredAt: { gt: new Date(now.getTime() - 14 * DAY_MS) }, lesson: { module: { courseId } } },
    orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
    select: { id: true, body: true, answer: true, answeredAt: true, lesson: lessonSelect },
  });
  if (!row) return null;
  const { lesson, answeredAt, ...rest } = row;
  return { ...rest, answeredAt: answeredAt!, lessonId: lesson.id, lessonTitle: lesson.title, courseSlug: lesson.module.course.slug };
}

export type AdminQuestionRow = LessonQuestionRow & {
  student: { name: string; email: string };
  lesson: { id: string; title: string; courseId: string; courseSlug: string; courseTitle: string };
};

/** For the trainer: open questions, the longest waiting first, and the latest answers. */
export async function listQuestions(limit = 200): Promise<{ open: AdminQuestionRow[]; answered: AdminQuestionRow[] }> {
  const select = {
    id: true,
    body: true,
    positionSec: true,
    answer: true,
    answeredAt: true,
    createdAt: true,
    user: { select: { name: true, email: true } },
    lesson: lessonSelect,
  } as const;
  const [open, done] = await Promise.all([
    db.lessonQuestion.findMany({ where: { answeredAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: limit, select }),
    db.lessonQuestion.findMany({ where: { answeredAt: { not: null } }, orderBy: [{ answeredAt: "desc" }, { id: "desc" }], take: limit, select }),
  ]);
  const toRow = ({ user, lesson, ...r }: (typeof open)[number]): AdminQuestionRow => ({
    ...r,
    student: user,
    lesson: { id: lesson.id, title: lesson.title, courseId: lesson.module.course.id, courseSlug: lesson.module.course.slug, courseTitle: lesson.module.course.title },
  });
  return { open: open.map(toRow), answered: done.map(toRow) };
}

/** Writes or corrects the answer. A correction keeps the date the answer first came. */
export async function answerQuestion(id: string, answer: unknown, actorId: string, now: Date = new Date()): Promise<void> {
  const text = answerSchema.safeParse(answer);
  if (!text.success) throw new LearnError("INVALID_INPUT");
  await db.$transaction(async (tx) => {
    const question = await tx.lessonQuestion.findUnique({ where: { id }, select: { answeredAt: true } });
    if (!question) throw new LearnError("NOT_FOUND", "question not found");
    await tx.lessonQuestion.update({ where: { id }, data: { answer: text.data, answeredAt: question.answeredAt ?? now } });
    await recordAudit({ actorId, action: question.answeredAt ? "question.answerEdit" : "question.answer", entityType: "LessonQuestion", entityId: id }, tx);
  });
}

/** Questions the trainer has not answered yet (the sidebar badge). */
export async function countOpenQuestions(): Promise<number> {
  return db.lessonQuestion.count({ where: { answeredAt: null } });
}
