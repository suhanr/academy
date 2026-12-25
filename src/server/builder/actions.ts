"use server";

// The course builder's calls. Every export is a publicly callable HTTP endpoint: only async
// functions, `requireAdmin()` first, the admin's id goes to the service for the audit log.
//
// Nothing here revalidates a path. The builder keeps its own copy of the course, and every page that
// shows courses is rendered per request, so a refresh would only make each autosave slower.

import { z } from "zod";
import { LESSON_BLOCKS } from "@/lib/lesson-blocks";
import type { AdminCreateResult, AdminResult } from "@/server/admin/result";
import { runAdminAction } from "@/server/admin/run";
import { requireAdmin } from "@/server/auth/guards";
import { duplicateCourse, publishCourse, unpublishCourse } from "@/server/courses/service";
import { createLiveSession, updateLiveSession } from "@/server/learning/live";
import { retryVideo } from "@/server/video/upload";
import { clearBlock, deleteLessonFile, getLessonData, renameLessonFile, saveContent, setLessonMinutes, type ContentInput, type LessonData } from "./content";
import { getBuilderCourse, saveCourse, type SaveCourseInput } from "./course";
import type { BuilderCourse } from "./model";

const INVALID = { ok: false, error: "admin.error.invalidInput" } as const;
const NOT_FOUND = { ok: false, error: "admin.error.notFound" } as const;
type Failure = Extract<AdminResult, { ok: false }>;

const id = z.string().min(1).max(64);
const valid = (...ids: unknown[]): boolean => ids.every((v) => id.safeParse(v).success);

export async function loadCourseAction(courseId: string): Promise<{ ok: true; course: BuilderCourse } | Failure> {
  await requireAdmin();
  if (!valid(courseId)) return INVALID;
  return runAdminAction("loadCourseAction", async () => {
    const course = await getBuilderCourse(courseId);
    return course ? { ok: true as const, course } : NOT_FOUND;
  });
}

export async function saveCourseAction(courseId: string, input: SaveCourseInput): Promise<{ ok: true; revision: number } | Failure> {
  const admin = await requireAdmin();
  if (!valid(courseId)) return INVALID;
  return runAdminAction("saveCourseAction", async () => ({ ok: true as const, ...(await saveCourse(courseId, input, admin.id)) }));
}

export async function setPublishedAction(courseId: string, published: boolean): Promise<{ ok: true; revision: number } | Failure> {
  const admin = await requireAdmin();
  if (!valid(courseId) || typeof published !== "boolean") return INVALID;
  return runAdminAction("setPublishedAction", async () => {
    const course = await (published ? publishCourse : unpublishCourse)(courseId, admin.id);
    return { ok: true as const, revision: course.updatedAt.getTime() };
  });
}

export async function duplicateCourseAction(courseId: string, title: string): Promise<AdminCreateResult> {
  const admin = await requireAdmin();
  const name = z.string().trim().min(1).max(300).safeParse(title);
  if (!valid(courseId) || !name.success) return INVALID;
  return runAdminAction("duplicateCourseAction", async () => ({ ok: true as const, id: (await duplicateCourse(courseId, name.data, admin.id)).id }));
}

export async function loadLessonAction(courseId: string, lessonId: string): Promise<{ ok: true; lesson: LessonData } | Failure> {
  await requireAdmin();
  if (!valid(courseId, lessonId)) return INVALID;
  return runAdminAction("loadLessonAction", async () => ({ ok: true as const, lesson: await getLessonData(courseId, lessonId) }));
}

export async function saveContentAction(lessonId: string, version: string, input: ContentInput): Promise<{ ok: true; version: string } | Failure> {
  const admin = await requireAdmin();
  if (!valid(lessonId) || typeof version !== "string") return INVALID;
  return runAdminAction("saveContentAction", async () => ({ ok: true as const, ...(await saveContent(lessonId, version, input, admin.id)) }));
}

export async function clearBlockAction(lessonId: string, kind: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const block = z.enum(LESSON_BLOCKS).safeParse(kind);
  if (!valid(lessonId) || !block.success) return INVALID;
  return runAdminAction("clearBlockAction", async () => {
    await clearBlock(lessonId, block.data, admin.id);
    return { ok: true as const };
  });
}

export async function setLessonMinutesAction(lessonId: string, minutes: number | null): Promise<{ ok: true; durationSec: number | null } | Failure> {
  const admin = await requireAdmin();
  if (!valid(lessonId)) return INVALID;
  return runAdminAction("setLessonMinutesAction", async () => ({ ok: true as const, durationSec: await setLessonMinutes(lessonId, minutes, admin.id) }));
}

/** Sends a video that could not be prepared through the converter once more. */
export async function retryVideoAction(lessonId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!valid(lessonId)) return INVALID;
  return runAdminAction("retryVideoAction", async () => {
    await retryVideo(lessonId, admin.id);
    return { ok: true as const };
  });
}

export async function renameLessonFileAction(fileId: string, title: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!valid(fileId) || typeof title !== "string") return INVALID;
  return runAdminAction("renameLessonFileAction", async () => {
    await renameLessonFile(fileId, title, admin.id);
    return { ok: true as const };
  });
}

export async function deleteLessonFileAction(fileId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!valid(fileId)) return INVALID;
  return runAdminAction("deleteLessonFileAction", async () => {
    await deleteLessonFile(fileId, admin.id);
    return { ok: true as const };
  });
}

const liveInput = z.object({
  title: z.string(),
  /** Bangladesh clock, "2026-03-02T19:30". */
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  durationMin: z.number(),
  capacity: z.number(),
  meetingUrl: z.string(),
});

/** Plans the live class of a lesson, or changes the planned one when `sessionId` is given. */
export async function saveLessonLiveAction(courseId: string, lessonId: string, sessionId: string | null, input: z.input<typeof liveInput>): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = liveInput.safeParse(input);
  if (!valid(courseId, lessonId, sessionId ?? "new") || !parsed.success) return INVALID;
  const data = { ...parsed.data, startsAt: new Date(`${parsed.data.startsAt}:00+06:00`) };
  return runAdminAction("saveLessonLiveAction", async () => {
    if (sessionId) await updateLiveSession(sessionId, data, admin.id);
    else await createLiveSession(courseId, { ...data, lessonId }, admin.id);
    return { ok: true as const };
  });
}
