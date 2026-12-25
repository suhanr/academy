import { db } from "@/lib/db";
import { lessonBlocks, type LessonBlockKind } from "@/lib/lesson-blocks";
import { lessonStates, type LessonState } from "@/lib/lesson-state";
import type { Viewer } from "./access";
import { lessonCompletion, type LessonCompletion } from "./completion";
import { listLessonLive, type StudentLiveRow } from "./live";
import { getPracticeForStudent, type StudentPractice } from "./practice";
import { courseProgress } from "./progress";
import { getQuizForStudent, type StudentQuiz } from "./quiz";

export type LearnLesson = {
  id: string;
  title: string;
  durationSec: number | null;
  hasVideo: boolean;
  hasQuiz: boolean;
  completed: boolean;
  /** Whether this viewer may open it. Nothing is locked for admins. */
  state: LessonState;
};

export type LearnCourse = {
  id: string;
  slug: string;
  title: string;
  progress: { total: number; completed: number; percent: number };
  /** The first lesson not done yet: where "continue" goes, and what a locked lesson waits for. */
  currentId: string | null;
  modules: Array<{ id: string; title: string; subtitle: string; lessons: LearnLesson[] }>;
};

const byPosition = [{ position: "asc" }, { id: "asc" }] as const;

/** The course outline with the viewer's progress; null unless they are enrolled (or an admin). */
export async function getLearnCourse(viewer: Viewer, slug: string): Promise<LearnCourse | null> {
  if (typeof slug !== "string" || slug === "") return null;
  const course = await db.course.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      sequential: true,
      modules: {
        orderBy: [...byPosition],
        select: {
          id: true,
          title: true,
          subtitle: true,
          lessons: {
            orderBy: [...byPosition],
            select: { id: true, title: true, durationSec: true, isFreePreview: true, video: { select: { status: true } }, quiz: { select: { id: true } } },
          },
        },
      },
    },
  });
  if (!course) return null;
  if (viewer.role !== "ADMIN") {
    const enrollment = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: viewer.id, courseId: course.id } },
      select: { id: true },
    });
    if (!enrollment) return null;
  }
  const progress = await courseProgress(viewer.id, course.id);
  const { states, currentId } = lessonStates(
    course.modules.flatMap((m) => m.lessons).map((l) => ({ id: l.id, isFreePreview: l.isFreePreview, completed: progress.completedLessonIds.has(l.id) })),
    course.sequential && viewer.role !== "ADMIN",
  );
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    progress: { total: progress.total, completed: progress.completed, percent: progress.percent },
    currentId,
    modules: course.modules.map((m) => ({
      id: m.id,
      title: m.title,
      subtitle: m.subtitle,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        durationSec: l.durationSec,
        hasVideo: l.video?.status === "READY",
        hasQuiz: l.quiz !== null,
        completed: progress.completedLessonIds.has(l.id),
        state: states.get(l.id) ?? "locked",
      })),
    })),
  };
}

/** Where "Continue" should go: the first unfinished lesson, else the first lesson. */
export function resumeLessonId(course: LearnCourse): string | null {
  return course.currentId ?? course.modules.flatMap((m) => m.lessons)[0]?.id ?? null;
}

export type LessonView = {
  id: string;
  title: string;
  description: string | null;
  body: string;
  /** The kinds of content that are really there, in the trainer's order. */
  blocks: LessonBlockKind[];
  video: { id: string; status: "UPLOADING" | "PROCESSING" | "READY" | "FAILED" } | null;
  quiz: StudentQuiz | null;
  practice: StudentPractice | null;
  files: Array<{ id: string; title: string; fileName: string; sizeBytes: number }>;
  live: StudentLiveRow[];
  positionSec: number;
} & LessonCompletion;

/** Everything on a lesson. Callers must have checked access, also that the lesson is not locked. */
export async function getLessonView(userId: string, lessonId: string): Promise<LessonView | null> {
  const [lesson, completion, quiz, practice, live] = await Promise.all([
    db.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        title: true,
        description: true,
        body: true,
        blocks: true,
        video: { select: { id: true, status: true } },
        files: { orderBy: [...byPosition], select: { id: true, title: true, fileName: true, sizeBytes: true } },
        progress: { where: { userId }, select: { positionSec: true } },
      },
    }),
    lessonCompletion(userId, lessonId),
    getQuizForStudent(userId, lessonId),
    getPracticeForStudent(userId, lessonId),
    listLessonLive(userId, lessonId),
  ]);
  if (!lesson || !completion) return null;
  const { progress, blocks, ...rest } = lesson;
  const usableQuiz = quiz && quiz.questions.length > 0 ? quiz : null;
  const content = {
    VIDEO: lesson.video?.status === "READY",
    TEXT: lesson.body.trim() !== "" || !!lesson.description?.trim(),
    QUIZ: usableQuiz !== null,
    PRACTICE: practice !== null,
    FILE: lesson.files.length > 0,
    LIVE: live.length > 0,
  };
  return {
    ...rest,
    ...completion,
    blocks: lessonBlocks(blocks, content).flatMap((b) => (b.filled ? [b.kind] : [])),
    quiz: usableQuiz,
    practice,
    live,
    positionSec: progress[0]?.positionSec ?? 0,
  };
}

export type AdminLessonEdit = {
  id: string;
  title: string;
  description: string | null;
  durationSec: number | null;
  courseId: string;
  isFreePreview: boolean;
  video: { status: "UPLOADING" | "PROCESSING" | "READY" | "FAILED"; originalName: string; durationSec: number | null; error: string | null } | null;
};

export async function getLessonForAdmin(courseId: string, lessonId: string): Promise<AdminLessonEdit | null> {
  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, module: { courseId } },
    select: {
      id: true,
      title: true,
      description: true,
      durationSec: true,
      isFreePreview: true,
      video: { select: { status: true, originalName: true, durationSec: true, error: true } },
    },
  });
  return lesson ? { ...lesson, courseId } : null;
}
