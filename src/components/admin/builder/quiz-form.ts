import type { ContentInput, QuizData } from "@/server/builder/content";
import { newId } from "@/server/builder/model";
import { parseQuizText, QUIZ_LIMITS, type QuizQuestionInput } from "@/server/learning/quiz-text";

// The quiz as the trainer is typing it: questions may still be half done.

export type QuizRow = { id: string; text: string; options: string[]; /** -1 until one is picked. */ correct: number; explanation: string };
export type QuizForm = { pass: number | null; limit: number | null; negative: number | null; rows: QuizRow[] };
export type QuizProblem = "text" | "options" | "correct";

// Not a counter: rows also come back from an earlier visit (see keep-drafts.ts).
export const blankRow = (): QuizRow => ({ id: newId(), text: "", options: ["", "", ""], correct: -1, explanation: "" });
export const rowOf = (q: QuizQuestionInput): QuizRow => ({ id: newId(), text: q.text, options: q.options, correct: q.correctIndex, explanation: q.explanation ?? "" });

export function quizForm(quiz: QuizData | null): QuizForm {
  if (!quiz) return { pass: 60, limit: null, negative: null, rows: [blankRow()] };
  return { pass: quiz.passPercent, limit: quiz.timeLimitMin, negative: quiz.negativePercent || null, rows: quiz.questions.map(rowOf) };
}

export const isBlank = (q: QuizRow): boolean => [q.text, q.explanation, ...q.options].every((x) => x.trim() === "");

/** What a question still needs, or null. An untouched question needs nothing: it is just not there yet. */
export function problemOf(q: QuizRow): QuizProblem | null {
  if (isBlank(q)) return null;
  if (!q.text.trim()) return "text";
  if (q.options.filter((o) => o.trim()).length < QUIZ_LIMITS.minOptions) return "options";
  return q.options[q.correct]?.trim() ? null : "correct";
}

/** The quiz to store, or null while a question is half done or there is none. */
export function quizInput(form: QuizForm): ContentInput | null {
  const rows = form.rows.filter((q) => !isBlank(q));
  if (rows.length === 0 || rows.some((q) => problemOf(q))) return null;
  return {
    kind: "QUIZ",
    data: {
      passPercent: form.pass ?? 60,
      timeLimitMin: form.limit,
      negativePercent: form.negative ?? 0,
      questions: rows.map((q) => {
        // Empty options are simply left out; the right one may move up by that.
        const kept = q.options.map((text, i) => ({ text: text.trim(), right: i === q.correct })).filter((o) => o.text);
        return { text: q.text.trim(), options: kept.map((o) => o.text), correctIndex: kept.findIndex((o) => o.right), ...(q.explanation.trim() ? { explanation: q.explanation.trim() } : {}) };
      }),
    },
  };
}

/** Reads questions pasted as text. When one cannot be read, says which (counted from 1). */
export function readPasted(source: string): { rows: QuizRow[] } | { bad: number } {
  const blocks = source.replace(/\r\n?/g, "\n").split(/\n\s*\n/).filter((b) => b.trim());
  const rows: QuizRow[] = [];
  for (const [i, block] of blocks.entries()) {
    const parsed = parseQuizText(block);
    if (!parsed) return { bad: i + 1 };
    rows.push(...parsed.map(rowOf));
  }
  return rows.length > 0 ? { rows } : { bad: 1 };
}
