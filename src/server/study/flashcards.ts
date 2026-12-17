import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { requireCourseAccess, type Viewer } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";
import { isGrade, nextState, NEW_CARD } from "./srs";

export const CARD_LIMITS = { maxCards: 500, maxSide: 500, sessionSize: 20 } as const;

export type CardInput = { front: string; back: string };

// Text the trainer types, one card per line: "front | back".
export function parseCardText(source: string): CardInput[] | null {
  const lines = source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");
  if (lines.length === 0 || lines.length > CARD_LIMITS.maxCards) return null;
  const cards: CardInput[] = [];
  for (const line of lines) {
    const bar = line.indexOf("|");
    if (bar === -1) return null;
    const front = line.slice(0, bar).trim();
    const back = line.slice(bar + 1).trim();
    if (front === "" || back === "" || front.length > CARD_LIMITS.maxSide || back.length > CARD_LIMITS.maxSide) return null;
    cards.push({ front, back });
  }
  return cards;
}

export function formatCardText(cards: CardInput[]): string {
  return cards.map((c) => `${c.front} | ${c.back}`).join("\n");
}

const cardsSchema = z
  .array(z.object({ front: z.string().trim().min(1).max(CARD_LIMITS.maxSide), back: z.string().trim().min(1).max(CARD_LIMITS.maxSide) }))
  .max(CARD_LIMITS.maxCards);

/**
 * Makes the course's deck equal to `cards`. A card whose front text is unchanged keeps its row, so
 * the students' review history survives edits; new fronts are added, removed ones deleted.
 */
export async function saveDeck(courseId: string, cards: CardInput[], actorId: string): Promise<void> {
  const parsed = cardsSchema.safeParse(cards);
  if (!parsed.success) throw new LearnError("INVALID_INPUT", "cards");
  await db.$transaction(async (tx) => {
    const course = await tx.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new LearnError("NOT_FOUND", "course not found");
    const existing = await tx.flashcard.findMany({ where: { courseId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, front: true } });
    const pool = new Map<string, string[]>();
    for (const e of existing) pool.set(e.front, [...(pool.get(e.front) ?? []), e.id]);
    const keep = new Set<string>();
    for (const [position, card] of parsed.data.entries()) {
      const id = pool.get(card.front)?.shift();
      if (id) {
        keep.add(id);
        await tx.flashcard.update({ where: { id }, data: { back: card.back, position } });
      } else {
        await tx.flashcard.create({ data: { courseId, front: card.front, back: card.back, position } });
      }
    }
    const drop = existing.filter((e) => !keep.has(e.id)).map((e) => e.id);
    if (drop.length > 0) await tx.flashcard.deleteMany({ where: { id: { in: drop } } });
    await recordAudit({ actorId, action: "flashcards.save", entityType: "Course", entityId: courseId, meta: { cards: parsed.data.length } }, tx);
  });
}

export async function getDeckForEdit(courseId: string): Promise<CardInput[]> {
  return db.flashcard.findMany({ where: { courseId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { front: true, back: true } });
}

export type ReviewCard = { id: string; front: string; back: string };
export type DeckSummary = { total: number; due: number };

/** How many cards the course has and how many of them are due (new cards count as due). */
export async function deckSummary(userId: string, courseId: string, now: Date = new Date()): Promise<DeckSummary> {
  const [total, notDue] = await Promise.all([
    db.flashcard.count({ where: { courseId } }),
    db.cardReview.count({ where: { userId, card: { courseId }, dueAt: { gt: now } } }),
  ]);
  return { total, due: total - notDue };
}

/** The next batch to study: overdue cards first (oldest first), then new cards in deck order. */
export async function dueCards(viewer: Viewer, courseId: string, now: Date = new Date(), limit: number = CARD_LIMITS.sessionSize): Promise<ReviewCard[]> {
  await requireCourseAccess(viewer, courseId);
  const cards = await db.flashcard.findMany({
    where: { courseId, OR: [{ reviews: { none: { userId: viewer.id } } }, { reviews: { some: { userId: viewer.id, dueAt: { lte: now } } } }] },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { id: true, front: true, back: true, reviews: { where: { userId: viewer.id }, select: { dueAt: true } } },
  });
  cards.sort((a, b) => (a.reviews[0]?.dueAt.getTime() ?? Infinity) - (b.reviews[0]?.dueAt.getTime() ?? Infinity));
  return cards.slice(0, limit).map(({ id, front, back }) => ({ id, front, back }));
}

/** Records how well the student remembered a card (0 again, 1 hard, 2 good, 3 easy). */
export async function reviewCard(viewer: Viewer, cardId: string, grade: unknown, now: Date = new Date()): Promise<void> {
  if (typeof cardId !== "string" || cardId.length === 0 || cardId.length > 64 || !isGrade(grade)) throw new LearnError("INVALID_INPUT");
  const card = await db.flashcard.findUnique({ where: { id: cardId }, select: { id: true, courseId: true } });
  if (!card) throw new LearnError("NOT_FOUND", "card not found");
  await requireCourseAccess(viewer, card.courseId);
  const prev = await db.cardReview.findUnique({ where: { userId_cardId: { userId: viewer.id, cardId } }, select: { ease: true, intervalDays: true, reps: true } });
  const next = nextState(prev ?? NEW_CARD, grade, now);
  await db.cardReview.upsert({
    where: { userId_cardId: { userId: viewer.id, cardId } },
    create: { userId: viewer.id, cardId, ...next, lastReviewedAt: now },
    update: { ...next, lastReviewedAt: now },
  });
}
