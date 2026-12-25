// What a lesson can hold. `Lesson.blocks` lists what the trainer placed, in order; the content
// itself lives in its own tables. A placed block without content is "empty": the trainer sees it
// as still to do, students never see it.

export const LESSON_BLOCKS = ["VIDEO", "TEXT", "QUIZ", "PRACTICE", "FILE", "LIVE"] as const;
export type LessonBlockKind = (typeof LESSON_BLOCKS)[number];

/** Which kinds of content really exist on a lesson. */
export type LessonContent = Record<LessonBlockKind, boolean>;
export type LessonBlockState = { kind: LessonBlockKind; filled: boolean };

export function isLessonBlock(value: unknown): value is LessonBlockKind {
  return typeof value === "string" && (LESSON_BLOCKS as readonly string[]).includes(value);
}

/** The blocks to show: the placed ones in their order, then content that was never placed. */
export function lessonBlocks(placed: readonly LessonBlockKind[], content: LessonContent): LessonBlockState[] {
  const order = [...new Set(placed), ...LESSON_BLOCKS.filter((k) => content[k] && !placed.includes(k))];
  return order.map((kind) => ({ kind, filled: content[kind] }));
}
