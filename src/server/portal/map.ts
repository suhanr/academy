import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { lessonStates } from "@/lib/lesson-state";
import type { Viewer } from "@/server/learning/access";
import { lessonCompletion, type LessonNeed } from "@/server/learning/completion";

/** "now" is the one lesson to continue with; "open" may be opened too; "locked" waits for "now". */
export type MapLesson = { id: string; title: string; minutes: number | null; state: "done" | "now" | "open" | "locked" };
export type MapModule = { id: string; title: string; subtitle: string; state: "done" | "now" | "wait"; lessons: MapLesson[] };

export type NextLesson = {
  id: string;
  title: string;
  /** Places counted from 1: "module 3, lesson 2". */
  module: number;
  lesson: number;
  minutes: number | null;
  /** Still to watch; null when the video was not started, is watched already or there is none. */
  minutesLeft: number | null;
  /** Share of the video that is behind the student, 0-100. */
  percent: number;
  /** The video is watched and only the lesson's quiz or practice is left. */
  videoDone: boolean;
};

export type LearningMap = {
  slug: string;
  title: string;
  total: number;
  completed: number;
  finished: boolean;
  modules: MapModule[];
  next: NextLesson | null;
};

const byPosition: { position?: "asc"; id?: "asc" }[] = [{ position: "asc" }, { id: "asc" }];

const courseSelect = {
  slug: true,
  title: true,
  sequential: true,
  modules: {
    orderBy: byPosition,
    select: {
      id: true,
      title: true,
      subtitle: true,
      lessons: {
        orderBy: byPosition,
        select: { id: true, title: true, durationSec: true, isFreePreview: true, video: { select: { status: true, durationSec: true } } },
      },
    },
  },
} satisfies Prisma.CourseSelect;

type CourseRow = NonNullable<Awaited<ReturnType<typeof findCourse>>>;
const findCourse = (where: { id: string } | { slug: string; status: "PUBLISHED" }) => db.course.findFirst({ where, select: courseSelect });
type LessonRow = CourseRow["modules"][number]["lessons"][number];

const lengthSec = (l: LessonRow) => (l.video?.status === "READY" ? (l.video.durationSec ?? l.durationSec) : l.durationSec) ?? 0;
const minutesOf = (l: LessonRow) => (lengthSec(l) > 0 ? Math.max(1, Math.round(lengthSec(l) / 60)) : null);

type Place = { positionSec: number; needs: LessonNeed[] };
const NOWHERE: Place = { positionSec: 0, needs: [] };

/** The saved place alone does not tell: whoever dragged the video to its end still has to watch it. */
function videoPlace(l: LessonRow, { positionSec, needs }: Place): Pick<NextLesson, "minutesLeft" | "percent" | "videoDone"> {
  const total = lengthSec(l);
  if (l.video?.status !== "READY" || total <= 0 || positionSec <= 0) return { minutesLeft: null, percent: 0, videoDone: false };
  const video = needs.find((n) => n.kind === "VIDEO");
  const watched = video?.done ?? false;
  const left = watched ? 0 : Math.min(total, Math.max(0, total - positionSec, video?.leftSec ?? 0));
  return { minutesLeft: Math.ceil(left / 60) || null, percent: Math.round((1 - left / total) * 100), videoDone: watched && needs.some((n) => !n.done) };
}

function toMap(course: CourseRow, stateOf: (id: string) => MapLesson["state"], nextId: string | null, place: Place): LearningMap {
  const all = course.modules.flatMap((m) => m.lessons);
  const completed = all.filter((l) => stateOf(l.id) === "done").length;
  let next: NextLesson | null = null;
  const modules = course.modules.map((m, mi): MapModule => {
    const li = m.lessons.findIndex((l) => l.id === nextId);
    if (li >= 0) next = { id: m.lessons[li].id, title: m.lessons[li].title, module: mi + 1, lesson: li + 1, minutes: minutesOf(m.lessons[li]), ...videoPlace(m.lessons[li], place) };
    return {
      id: m.id,
      title: m.title,
      subtitle: m.subtitle,
      state: li >= 0 ? "now" : m.lessons.length > 0 && m.lessons.every((l) => stateOf(l.id) === "done") ? "done" : "wait",
      lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, minutes: minutesOf(l), state: stateOf(l.id) })),
    };
  });
  return { slug: course.slug, title: course.title, total: all.length, completed, finished: all.length > 0 && completed === all.length, modules, next };
}

/** A course the viewer is enrolled in, as their learning map; null when they are not enrolled. */
export async function getLearningMap(viewer: Viewer, courseId: string): Promise<LearningMap | null> {
  const enrolled = await db.enrollment.findUnique({ where: { userId_courseId: { userId: viewer.id, courseId } }, select: { id: true } });
  const course = enrolled && (await findCourse({ id: courseId }));
  if (!course) return null;
  const progress = await db.lessonProgress.findMany({
    where: { userId: viewer.id, lesson: { module: { courseId } } },
    select: { lessonId: true, completedAt: true, positionSec: true },
  });
  const byLesson = new Map(progress.map((p) => [p.lessonId, p]));
  const lessons = course.modules.flatMap((m) => m.lessons).map((l) => ({ id: l.id, isFreePreview: l.isFreePreview, completed: byLesson.get(l.id)?.completedAt != null }));
  const { states, currentId } = lessonStates(lessons, course.sequential && viewer.role !== "ADMIN");
  const positionSec = (currentId && byLesson.get(currentId)?.positionSec) || 0;
  const needs = currentId && positionSec > 0 ? ((await lessonCompletion(viewer.id, currentId))?.needs ?? []) : [];
  return toMap(course, (id) => (id === currentId ? "now" : states.get(id)!), currentId, { positionSec, needs });
}

/** A published course for someone who is not in it yet: only the free lessons are open. */
export async function getPreviewMap(slug: string): Promise<LearningMap | null> {
  const course = await findCourse({ slug, status: "PUBLISHED" });
  if (!course) return null;
  const free = course.modules.flatMap((m) => m.lessons).filter((l) => l.isFreePreview).map((l) => l.id);
  return toMap(course, (id) => (id === free[0] ? "now" : free.includes(id) ? "open" : "locked"), free[0] ?? null, NOWHERE);
}

export type MyCourse = { id: string; slug: string; title: string };

/** The student's courses: the one they worked on last first, then the untouched ones, newest first. */
export async function listMyCourses(userId: string): Promise<MyCourse[]> {
  const [rows, touched] = await Promise.all([
    db.enrollment.findMany({
      where: { userId, course: { kind: "VIDEO" } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { course: { select: { id: true, slug: true, title: true } } },
    }),
    db.lessonProgress.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, select: { lesson: { select: { module: { select: { courseId: true } } } } } }),
  ]);
  const order = [...new Set(touched.map((p) => p.lesson.module.courseId))];
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return rows.map((r) => r.course).sort((a, b) => rank(a.id) - rank(b.id));
}
