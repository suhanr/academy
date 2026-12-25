import { cache } from "react";
import { db } from "@/lib/db";
import type { LessonBlockKind } from "@/lib/lesson-blocks";

export type OutlineLesson = {
  id: string;
  title: string;
  durationSec: number | null;
  /** Open to everyone, without an account. */
  free: boolean;
  /** What the lesson opens with; only its icon is drawn from this. */
  kind: LessonBlockKind;
};
export type OutlineModule = { id: string; title: string; subtitle: string; lessons: OutlineLesson[] };
export type CourseOutline = {
  modules: OutlineModule[];
  lessonCount: number;
  practiceCount: number;
  /** The free lessons in course order. */
  free: OutlineLesson[];
};

const byPosition = [{ position: "asc" }, { id: "asc" }] as const;

/** A placed video block without a ready video is still empty, so it does not count as the opening. */
function openingKind(blocks: LessonBlockKind[], hasVideo: boolean): LessonBlockKind {
  return blocks.find((b) => b !== "VIDEO" || hasVideo) ?? (hasVideo ? "VIDEO" : "TEXT");
}

/**
 * The table of contents the public pages draw: names, lengths and what is free, never the content
 * itself. Only published courses have one; modules without lessons are left out.
 */
export const getCourseOutline = cache(async (courseId: string): Promise<CourseOutline> => {
  const rows = await db.module.findMany({
    where: { courseId, course: { status: "PUBLISHED" }, lessons: { some: {} } },
    orderBy: [...byPosition],
    select: {
      id: true,
      title: true,
      subtitle: true,
      lessons: {
        orderBy: [...byPosition],
        select: {
          id: true,
          title: true,
          durationSec: true,
          isFreePreview: true,
          blocks: true,
          video: { select: { status: true } },
          practice: { select: { id: true } },
        },
      },
    },
  });
  const lessons = rows.flatMap((m) => m.lessons);
  const modules = rows.map((m) => ({
    id: m.id,
    title: m.title,
    subtitle: m.subtitle,
    lessons: m.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      durationSec: l.durationSec,
      free: l.isFreePreview,
      kind: openingKind(l.blocks, l.video?.status === "READY"),
    })),
  }));
  return {
    modules,
    lessonCount: lessons.length,
    practiceCount: lessons.filter((l) => l.practice !== null).length,
    free: modules.flatMap((m) => m.lessons).filter((l) => l.free),
  };
});
