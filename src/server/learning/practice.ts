import { db } from "@/lib/db";
import { checkPractice, parsePractice, publicPractice, type PracticeAnswer, type PracticeContent, type PracticeResult, type PublicPractice } from "@/lib/practice";
import { createRateLimiter } from "@/lib/rate-limit";
import { settleLesson } from "./completion";
import { LearnError } from "./errors";

/** Enough for honest tries, too slow for trying out every order. Per student and practice. */
export const PRACTICE_TRIES = { max: 20, windowMs: 5 * 60_000 } as const;
const tries = createRateLimiter(PRACTICE_TRIES);

export type StudentPractice = {
  title: string;
  view: PublicPractice;
  passed: boolean;
  /** What the student handed in last (the passed one, if any), so a reload shows it again. */
  last: { answer: PracticeAnswer; result: PracticeResult } | null;
};

type Loaded = { id: string; title: string; hint: string; content: PracticeContent };

/** Null when the lesson has no practice or the trainer has not finished it. */
async function load(lessonId: string): Promise<Loaded | null> {
  const row = await db.practice.findUnique({ where: { lessonId }, select: { id: true, title: true, hint: true, kind: true, data: true } });
  const content = row && parsePractice(row.kind, row.data);
  return row && content ? { id: row.id, title: row.title, hint: row.hint, content } : null;
}

const seedFor = (practiceId: string, userId: string) => practiceId + userId;

/** The practice as a student sees it: shuffled, without the answers. Callers must have checked access. */
export async function getPracticeForStudent(userId: string, lessonId: string): Promise<StudentPractice | null> {
  const p = await load(lessonId);
  if (!p) return null;
  const seed = seedFor(p.id, userId);
  const last = await db.practiceAttempt.findFirst({
    where: { userId, practiceId: p.id },
    orderBy: [{ passed: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    select: { answer: true, passed: true },
  });
  const passed = last?.passed ?? false;
  const result = last && checkPractice(p.content, seed, last.answer);
  // An answer from before the trainer changed the practice no longer fits; the pass itself stays.
  const fits = last && result && result.passed === passed;
  return { title: p.title, view: publicPractice(p.content, seed), passed, last: fits ? { answer: last.answer as PracticeAnswer, result } : null };
}

export type PracticeOutcome = PracticeResult & {
  /** The trainer's nudge, after a wrong try. */
  hint?: string;
  /** This try was the last thing the lesson was waiting for. */
  completed: boolean;
};

/** Checks and records a try. Callers must have checked access. */
export async function submitPractice(userId: string, lessonId: string, answer: unknown): Promise<PracticeOutcome> {
  const p = await load(lessonId);
  if (!p) throw new LearnError("NOT_FOUND", "practice not found");
  const result = checkPractice(p.content, seedFor(p.id, userId), answer);
  if (!result) throw new LearnError("INVALID_INPUT", "practice answer");
  if (!tries.hit(`${userId}:${p.id}`).allowed) throw new LearnError("TOO_MANY");
  await db.practiceAttempt.create({ data: { userId, practiceId: p.id, passed: result.passed, answer: clean(p.content, answer as PracticeAnswer) } });
  if (!result.passed) return { ...result, ...(p.hint ? { hint: p.hint } : {}), completed: false };
  return { ...result, completed: await settleLesson(userId, lessonId) };
}

/** Lists are fully checked by checkPractice; of a written answer only the known ticks are kept. */
function clean(content: PracticeContent, answer: PracticeAnswer): PracticeAnswer {
  if (content.kind !== "WRITE" || Array.isArray(answer)) return answer;
  return { text: answer.text, checked: content.data.checklist.flatMap((_, i) => (answer.checked.includes(i) ? [i] : [])) };
}
