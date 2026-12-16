import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { LearnError } from "./errors";
import { completeLesson } from "./progress";
import { QUIZ_LIMITS, type QuizQuestionInput } from "./quiz-text";

const questionSchema = z.object({
  text: z.string().trim().min(1).max(QUIZ_LIMITS.maxText),
  options: z.array(z.string().trim().min(1).max(QUIZ_LIMITS.maxText)).min(QUIZ_LIMITS.minOptions).max(QUIZ_LIMITS.maxOptions),
  correctIndex: z.number().int().min(0),
  explanation: z.string().trim().max(1000).optional(),
});
const quizSchema = z.object({
  passPercent: z.number().int().min(1).max(100),
  questions: z.array(questionSchema).min(1).max(QUIZ_LIMITS.maxQuestions),
});

/** Creates or fully replaces the quiz of a lesson. Admin only (callers guard). */
export async function saveQuiz(
  lessonId: string,
  input: { passPercent: number; questions: QuizQuestionInput[] },
  actorId: string,
): Promise<void> {
  const parsed = quizSchema.safeParse(input);
  if (!parsed.success || parsed.data.questions.some((q) => q.correctIndex >= q.options.length)) {
    throw new LearnError("INVALID_INPUT", "quiz");
  }
  const { passPercent, questions } = parsed.data;
  await db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUnique({ where: { id: lessonId }, select: { id: true } });
    if (!lesson) throw new LearnError("NOT_FOUND", "lesson not found");
    const quiz = await tx.quiz.upsert({
      where: { lessonId },
      create: { lessonId, passPercent },
      update: { passPercent },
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
    await recordAudit(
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
): Promise<{ passPercent: number; questions: QuizQuestionInput[] } | null> {
  const quiz = await db.quiz.findUnique({
    where: { lessonId },
    select: {
      passPercent: true,
      questions: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { text: true, options: true, correctIndex: true, explanation: true },
      },
    },
  });
  if (!quiz) return null;
  return {
    passPercent: quiz.passPercent,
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
    questions: quiz.questions,
    passed: attempts.some((a) => a.passed),
    bestPercent: attempts.length === 0 ? null : Math.max(...attempts.map((a) => a.scorePercent)),
  };
}

export type QuizResult = {
  scorePercent: number;
  passed: boolean;
  passPercent: number;
  /** Per question, in order: whether it was right, plus the trainer's explanation when there is one. */
  results: Array<{ correct: boolean; explanation: string | null }>;
};

const answersSchema = z.array(z.number().int().min(-1).max(100)).max(QUIZ_LIMITS.maxQuestions);

/** Scores an attempt. `answers[i]` is the chosen option index for question i (-1 = unanswered). */
export async function submitQuiz(userId: string, lessonId: string, answers: unknown): Promise<QuizResult> {
  const parsedAnswers = answersSchema.safeParse(answers);
  if (!parsedAnswers.success) throw new LearnError("INVALID_INPUT", "answers");
  const quiz = await db.quiz.findUnique({
    where: { lessonId },
    select: {
      id: true,
      passPercent: true,
      questions: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { correctIndex: true, explanation: true, options: true },
      },
    },
  });
  if (!quiz) throw new LearnError("NOT_FOUND", "quiz not found");
  if (parsedAnswers.data.length !== quiz.questions.length) throw new LearnError("INVALID_INPUT", "answers");

  const results = quiz.questions.map((q, i) => ({
    correct: parsedAnswers.data[i] === q.correctIndex,
    explanation: q.explanation,
  }));
  const right = results.filter((r) => r.correct).length;
  const scorePercent = Math.round((right / quiz.questions.length) * 100);
  const passed = scorePercent >= quiz.passPercent;

  await db.quizAttempt.create({
    data: { userId, quizId: quiz.id, scorePercent, passed, answers: parsedAnswers.data },
  });
  if (passed) await completeLesson(userId, lessonId);
  return { scorePercent, passed, passPercent: quiz.passPercent, results };
}
