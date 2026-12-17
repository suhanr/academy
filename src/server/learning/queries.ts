import { db } from "@/lib/db";
import type { Viewer } from "./access";
import { courseProgress } from "./progress";
import { getQuizForStudent, type StudentQuiz } from "./quiz";

export type LearnLesson = {
  id: string;
  title: string;
  durationSec: number | null;
  hasVideo: boolean;
  hasQuiz: boolean;
  completed: boolean;
};

export type LearnCourse = {
  id: string;
  slug: string;
  title: string;
  progress: { total: number; completed: number; percent: number };
  modules: Array<{ id: string; title: string; lessons: LearnLesson[] }>;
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
      modules: {
        orderBy: [...byPosition],
        select: {
          id: true,
          title: true,
          lessons: {
            orderBy: [...byPosition],
            select: { id: true, title: true, durationSec: true, video: { select: { status: true } }, quiz: { select: { id: true } } },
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
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    progress: { total: progress.total, completed: progress.completed, percent: progress.percent },
    modules: course.modules.map((m) => ({
      id: m.id,
      title: m.title,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        durationSec: l.durationSec,
        hasVideo: l.video?.status === "READY",
        hasQuiz: l.quiz !== null,
        completed: progress.completedLessonIds.has(l.id),
      })),
    })),
  };
}

/** Where "Continue" should go: the first unfinished lesson, else the first lesson. */
export function resumeLessonId(course: LearnCourse): string | null {
  const all = course.modules.flatMap((m) => m.lessons);
  return (all.find((l) => !l.completed) ?? all[0])?.id ?? null;
}

export type LessonView = {
  id: string;
  title: string;
  description: string | null;
  video: { id: string; status: "UPLOADING" | "PROCESSING" | "READY" | "FAILED" } | null;
  quiz: StudentQuiz | null;
  positionSec: number;
  completed: boolean;
};

/** Callers must have checked access to the lesson. */
export async function getLessonView(userId: string, lessonId: string): Promise<LessonView | null> {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, title: true, description: true, video: { select: { id: true, status: true } } },
  });
  if (!lesson) return null;
  const [quiz, progress] = await Promise.all([
    getQuizForStudent(userId, lessonId),
    db.lessonProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
      select: { positionSec: true, completedAt: true },
    }),
  ]);
  return {
    id: lesson.id,
    title: lesson.title,
    description: lesson.description,
    video: lesson.video,
    quiz,
    positionSec: progress?.positionSec ?? 0,
    completed: progress?.completedAt != null,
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
