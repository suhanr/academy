import { db } from "@/lib/db";
import { introOf } from "@/server/builder/model";

export type PreviewLesson = {
  id: string;
  title: string;
  /** One or two lines about the lesson; "" when there are none. */
  intro: string;
  /** The reading text (markup: src/lib/lesson-text.ts); "" when there is none. */
  body: string;
  durationSec: number | null;
  video: { id: string } | null;
  /** The lesson also has a quiz or a practice, which only students get. */
  hasTask: boolean;
  course: { id: string; slug: string; title: string; priceBdt: number };
  /** Free-preview lessons of the same course, for the "more previews" list. */
  siblings: Array<{ id: string; title: string; hasVideo: boolean }>;
};

/**
 * A lesson anyone may watch without an account: it must be flagged as a free preview AND its
 * course must be published. Anything else is null, so ids of private lessons cannot be probed.
 */
export async function getPreviewLesson(courseSlug: string, lessonId: string): Promise<PreviewLesson | null> {
  if (typeof courseSlug !== "string" || courseSlug === "" || typeof lessonId !== "string" || lessonId === "" || lessonId.length > 64) return null;
  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, isFreePreview: true, module: { course: { slug: courseSlug, status: "PUBLISHED" } } },
    select: {
      id: true,
      title: true,
      description: true,
      body: true,
      durationSec: true,
      video: { select: { id: true, status: true } },
      quiz: { select: { id: true } },
      practice: { select: { id: true } },
      module: { select: { course: { select: { id: true, slug: true, title: true, priceBdt: true } } } },
    },
  });
  if (!lesson) return null;
  const course = lesson.module.course;
  const siblings = await db.lesson.findMany({
    where: { isFreePreview: true, module: { courseId: course.id }, NOT: { id: lesson.id } },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }, { id: "asc" }],
    select: { id: true, title: true, video: { select: { status: true } } },
  });
  return {
    id: lesson.id,
    title: lesson.title,
    intro: introOf(lesson),
    body: lesson.body,
    durationSec: lesson.durationSec,
    video: lesson.video?.status === "READY" ? { id: lesson.video.id } : null,
    hasTask: lesson.quiz !== null || lesson.practice !== null,
    course,
    siblings: siblings.map(({ video, ...l }) => ({ ...l, hasVideo: video?.status === "READY" })),
  };
}

/** True when this lesson's video may be streamed to anyone (free preview of a published course). */
export async function isPublicPreviewLesson(lessonId: string): Promise<boolean> {
  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, isFreePreview: true, module: { course: { status: "PUBLISHED" } } },
    select: { id: true },
  });
  return lesson !== null;
}

