export type LessonState = "done" | "open" | "locked";

/**
 * Which lessons a student may open. In a sequential course a lesson opens when every lesson before
 * it is done; lessons already done and free-preview lessons are always open. `lessons` is the whole
 * course in order. `currentId` is where "continue" goes: the first lesson not done yet, else null.
 */
export function lessonStates(
  lessons: ReadonlyArray<{ id: string; completed: boolean; isFreePreview: boolean }>,
  sequential: boolean,
): { states: Map<string, LessonState>; currentId: string | null } {
  const states = new Map<string, LessonState>();
  let currentId: string | null = null;
  for (const l of lessons) {
    if (l.completed) states.set(l.id, "done");
    else {
      states.set(l.id, !sequential || currentId === null || l.isFreePreview ? "open" : "locked");
      currentId ??= l.id;
    }
  }
  return { states, currentId };
}
