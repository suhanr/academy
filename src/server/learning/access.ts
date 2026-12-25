import { db } from "@/lib/db";
import { lessonStates } from "@/lib/lesson-state";
import { LearnError } from "./errors";

export type Viewer = { id: string; role: "STUDENT" | "ADMIN" };

export type LessonRef = { lessonId: string; moduleId: string; courseId: string; courseSlug: string };

/**
 * Resolves a lesson and checks that the viewer may use its content: admins always, students only
 * when enrolled in the lesson's course and when the lesson is open for them (LOCKED otherwise, see
 * lessonStates). A missing lesson and a missing enrolment look the same (NOT_FOUND), so lesson ids
 * cannot be probed.
 */
export async function requireLessonAccess(viewer: Viewer, lessonId: string): Promise<LessonRef> {
  if (typeof lessonId !== "string" || lessonId.length === 0 || lessonId.length > 64) {
    throw new LearnError("NOT_FOUND", "lesson not found");
  }
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, moduleId: true, module: { select: { courseId: true, course: { select: { slug: true, sequential: true } } } } },
  });
  if (!lesson) throw new LearnError("NOT_FOUND", "lesson not found");
  const ref: LessonRef = {
    lessonId: lesson.id,
    moduleId: lesson.moduleId,
    courseId: lesson.module.courseId,
    courseSlug: lesson.module.course.slug,
  };
  if (viewer.role === "ADMIN") return ref;
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: viewer.id, courseId: ref.courseId } },
    select: { id: true },
  });
  if (!enrollment) throw new LearnError("NOT_FOUND", "lesson not found");
  if (lesson.module.course.sequential && (await isLocked(viewer.id, ref.courseId, lessonId))) throw new LearnError("LOCKED", "lesson locked");
  return ref;
}

/** Only asked for sequential courses. The order must be the one of getLearnCourse. */
async function isLocked(userId: string, courseId: string, lessonId: string): Promise<boolean> {
  const lessons = await db.lesson.findMany({
    where: { module: { courseId } },
    orderBy: [{ module: { position: "asc" } }, { moduleId: "asc" }, { position: "asc" }, { id: "asc" }],
    select: { id: true, isFreePreview: true, progress: { where: { userId, completedAt: { not: null } }, select: { id: true } } },
  });
  const { states } = lessonStates(
    lessons.map((l) => ({ id: l.id, isFreePreview: l.isFreePreview, completed: l.progress.length > 0 })),
    true,
  );
  return states.get(lessonId) === "locked";
}

export async function requireCourseAccess(viewer: Viewer, courseId: string): Promise<void> {
  if (typeof courseId !== "string" || courseId.length === 0 || courseId.length > 64) {
    throw new LearnError("NOT_FOUND", "course not found");
  }
  if (viewer.role === "ADMIN") {
    const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new LearnError("NOT_FOUND", "course not found");
    return;
  }
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: viewer.id, courseId } },
    select: { id: true },
  });
  if (!enrollment) throw new LearnError("NOT_FOUND", "course not found");
}
