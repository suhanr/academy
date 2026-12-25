import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit, recordTyping } from "@/server/audit";
import { settleLesson } from "./completion";
import { LearnError } from "./errors";
import { QUIZ_LIMITS, type QuizQuestionInput } from "./quiz-text";

const questionSchema = z.object({
  text: z.string().trim().min(1).max(QUIZ_LIMITS.maxText),
  options: z.array(z.string().trim().min(1).max(QUIZ_LIMITS.maxText)).min(QUIZ_LIMITS.minOptions).max(QUIZ_LIMITS.maxOptions),
  correctIndex: z.number().int().min(0),
  explanation: z.string().trim().max(1000).optional(),
});
const quizSchema = z.object({
  passPercent: z.number().int().min(1).max(100),
  timeLimitMin: z.number().int().min(1).max(600).nullable().default(null),
  negativePercent: z.number().int().min(0).max(100).default(0),
  questions: z.array(questionSchema).min(1).max(QUIZ_LIMITS.maxQuestions),
});

/** Creates or fully replaces the quiz of a lesson. Admin only (callers guard). */
export async function saveQuiz(
  lessonId: string,
  input: { passPercent: number; timeLimitMin?: number | null; negativePercent?: number; questions: QuizQuestionInput[] },
  actorId: string,
): Promise<void> {
  const parsed = quizSchema.safeParse(input);
  if (!parsed.success || parsed.data.questions.some((q) => q.correctIndex >= q.options.length)) {
    throw new LearnError("INVALID_INPUT", "quiz");
  }
  const { passPercent, timeLimitMin, negativePercent, questions } = parsed.data;
  await db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUnique({ where: { id: lessonId }, select: { id: true } });
    if (!lesson) throw new LearnError("NOT_FOUND", "lesson not found");
    const quiz = await tx.quiz.upsert({
      where: { lessonId },
      create: { lessonId, passPercent, timeLimitMin, negativePercent },
      update: { passPercent, timeLimitMin, negativePercent },
      select: { id: true },
    });
    await tx.quizQuestion.deleteMany({ where: { quizId: quiz.id } });
    await tx.quizQuestion.createMany({
      data: questions.map((q, position) => ({
        quizId: quiz.id,
        text: q.text,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation ?? null,
        position,
      })),
    });
    await recordTyping(
      { actorId, action: "quiz.save", entityType: "Lesson", entityId: lessonId, meta: { questions: questions.length } },
      tx,
    );
  });
}

export async function deleteQuiz(lessonId: string, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const quiz = await tx.quiz.findUnique({ where: { lessonId }, select: { id: true } });
    if (!quiz) throw new LearnError("NOT_FOUND", "quiz not found");
    await tx.quiz.delete({ where: { id: quiz.id } });
    await recordAudit({ actorId, action: "quiz.delete", entityType: "Lesson", entityId: lessonId }, tx);
  });
}

export async function getQuizForEdit(
  lessonId: string,
): Promise<{ passPercent: number; timeLimitMin: number | null; negativePercent: number; questions: QuizQuestionInput[] } | null> {
  const quiz = await db.quiz.findUnique({
    where: { lessonId },
    select: {
      passPercent: true,
      timeLimitMin: true,
      negativePercent: true,
      questions: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { text: true, options: true, correctIndex: true, explanation: true },
      },
    },
  });
  if (!quiz) return null;
  return {
    passPercent: quiz.passPercent,
    timeLimitMin: quiz.timeLimitMin,
    negativePercent: quiz.negativePercent,
    questions: quiz.questions.map((q) => ({
      text: q.text,
      options: q.options,
      correctIndex: q.correctIndex,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    })),
  };
}

export type StudentQuiz = {
  quizId: string;
  passPercent: number;
  /** Minutes allowed per attempt, or null for an untimed quiz. */
  timeLimitMin: number | null;
  /** Percent of one right answer's mark taken off per wrong answer. */
  negativePercent: number;
  questions: Array<{ id: string; text: string; options: string[] }>;
  passed: boolean;
  bestPercent: number | null;
};

/** The quiz as a student sees it: never contains the right answers. */
export async function getQuizForStudent(userId: string, lessonId: string): Promise<StudentQuiz | null> {
  const quiz = await db.quiz.findUnique({
    where: { lessonId },
    select: {
      id: true,
      passPercent: true,
      timeLimitMin: true,
      negativePercent: true,
      questions: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, text: true, options: true } },
    },
  });
  if (!quiz) return null;
  const attempts = await db.quizAttempt.findMany({
    where: { userId, quizId: quiz.id },
    select: { scorePercent: true, passed: true },
  });
  return {
    quizId: quiz.id,
    passPercent: quiz.passPercent,
    timeLimitMin: quiz.timeLimitMin,
    negativePercent: quiz.negativePercent,
    questions: quiz.questions,
    passed: attempts.some((a) => a.passed),
    bestPercent: attempts.length === 0 ? null : Math.max(...attempts.map((a) => a.scorePercent)),
  };
}

export type QuizResult = {
  scorePercent: number;
  passed: boolean;
  passPercent: number;
  right: number;
  wrong: number;
  unanswered: number;
  /** Per question, in order: whether it was right, plus the trainer's explanation when there is one. */
  results: Array<{ correct: boolean; explanation: string | null }>;
  /** This attempt was the last thing the lesson was waiting for. */
  completed: boolean;
};

const answersSchema = z.array(z.number().int().min(-1).max(100)).max(QUIZ_LIMITS.maxQuestions);

/** Extra seconds allowed after the time limit, for the network and the auto-submit at zero. */
export const TIME_GRACE_SEC = 30;

/**
 * Marks: +1 per right answer, minus negativePercent/100 per wrong answer, 0 for unanswered; the
 * total never drops below zero. Returned as a whole percent of the questions' full marks.
 */
export function scoreQuiz(right: number, wrong: number, total: number, negativePercent: number): number {
  if (total <= 0) return 0;
  const marks = right - wrong * (negativePercent / 100);
  return Math.max(0, Math.round((marks / total) * 100));
}

export type QuizTimer = { remainingSec: number };

/**
 * Starts (or resumes) a timed attempt and says how many seconds are left. Calling it again while
 * an attempt is running keeps the original start, so reloading the page cannot reset the clock.
 * An untimed quiz answers `null`.
 */
export async function startQuiz(userId: string, lessonId: string, now: Date = new Date()): Promise<QuizTimer | null> {
  const quiz = await db.quiz.findUnique({ where: { lessonId }, select: { id: true, timeLimitMin: true } });
  if (!quiz) throw new LearnError("NOT_FOUND", "quiz not found");
  if (quiz.timeLimitMin === null) return null;
  const limitMs = quiz.timeLimitMin * 60_000;
  const existing = await db.quizStart.findUnique({ where: { userId_quizId: { userId, quizId: quiz.id } }, select: { startedAt: true } });
  let startedAt = existing?.startedAt;
  if (!startedAt || now.getTime() - startedAt.getTime() >= limitMs) {
    startedAt = now;
    await db.quizStart.upsert({
      where: { userId_quizId: { userId, quizId: quiz.id } },
      create: { userId, quizId: quiz.id, startedAt },
      update: { startedAt },
    });
  }
  return { remainingSec: Math.max(0, Math.ceil((startedAt.getTime() + limitMs - now.getTime()) / 1000)) };
}

/** Scores an attempt. `answers[i]` is the chosen option index for question i (-1 = unanswered). */
export async function submitQuiz(userId: string, lessonId: string, answers: unknown, now: Date = new Date()): Promise<QuizResult> {
  const parsedAnswers = answersSchema.safeParse(answers);
  if (!parsedAnswers.success) throw new LearnError("INVALID_INPUT", "answers");
  const quiz = await db.quiz.findUnique({
    where: { lessonId },
    select: {
      id: true,
      passPercent: true,
      timeLimitMin: true,
      negativePercent: true,
      questions: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { correctIndex: true, explanation: true, options: true },
      },
    },
  });
  if (!quiz) throw new LearnError("NOT_FOUND", "quiz not found");
  if (parsedAnswers.data.length !== quiz.questions.length) throw new LearnError("INVALID_INPUT", "answers");

  if (quiz.timeLimitMin !== null) {
    // A timed attempt must have been started, and must arrive before the clock (plus grace) runs out.
    const start = await db.quizStart.findUnique({ where: { userId_quizId: { userId, quizId: quiz.id } }, select: { startedAt: true } });
    const deadline = start ? start.startedAt.getTime() + quiz.timeLimitMin * 60_000 + TIME_GRACE_SEC * 1000 : 0;
    if (!start || now.getTime() > deadline) throw new LearnError("TIME_UP");
    await db.quizStart.delete({ where: { userId_quizId: { userId, quizId: quiz.id } } });
  }

  const results = quiz.questions.map((q, i) => ({
    correct: parsedAnswers.data[i] === q.correctIndex,
    explanation: q.explanation,
  }));
  const right = results.filter((r) => r.correct).length;
  const unanswered = parsedAnswers.data.filter((a) => a === -1).length;
  const wrong = quiz.questions.length - right - unanswered;
  const scorePercent = scoreQuiz(right, wrong, quiz.questions.length, quiz.negativePercent);
  const passed = scorePercent >= quiz.passPercent;

  await db.quizAttempt.create({
    data: { userId, quizId: quiz.id, scorePercent, passed, answers: parsedAnswers.data },
  });
  const completed = passed && (await settleLesson(userId, lessonId));
  return { scorePercent, passed, passPercent: quiz.passPercent, right, wrong, unanswered, results, completed };
}
