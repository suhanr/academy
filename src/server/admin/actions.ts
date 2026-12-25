"use server";

// Every export of this file is a publicly callable HTTP endpoint (Next server
// action). Rules: export ONLY async functions; each one calls `requireAdmin()`
// FIRST, before reading its arguments or touching the database; each one
// passes the admin's id to the service as `actorId` for the audit log.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth/guards";
import {
  addLesson,
  addModule,
  createCourse,
  deleteCourse,
  deleteLesson,
  deleteModule,
  publishCourse,
  reorderLessons,
  reorderModules,
  renameModule,
  unpublishCourse,
  updateCourse,
  updateLesson,
} from "@/server/courses/service";
import { CATEGORIES, COVER_THEMES, LEVELS } from "@/lib/catalog-meta";
import { enrollManually } from "@/server/enrollment/service";
import { cancelLiveSession, createLiveSession } from "@/server/learning/live";
import { deleteQuiz, saveQuiz } from "@/server/learning/quiz";
import { parseQuizText } from "@/server/learning/quiz-text";
import { deleteVideo, retryVideo } from "@/server/video/upload";
import { saveContact } from "@/server/settings/contact";
import { setSetting } from "@/server/settings/service";
import { deleteMedia, updateMedia } from "@/server/media/service";
import { cancelOrder, markOrderPaid } from "@/server/payments/orders";
import { createCoupon, deleteCoupon, setCouponActive } from "@/server/payments/coupons";
import { createNotice, deleteNotice, NOTICE_KINDS } from "@/server/portal/notices";
import { createAssignment, deleteAssignment, gradeSubmission } from "@/server/portal/assignments";
import { parseCardText, saveDeck } from "@/server/study/flashcards";
import { setLessonPreview } from "@/server/study/preview";
import { deleteReport, resolveReport } from "@/server/study/reports";
import { deleteRequest, REQUEST_STATUSES, setRequestStatus } from "@/server/study/requests";
import type { AdminCreateResult, AdminResult } from "./result";
import { runAdminAction } from "./run";

const INVALID = { ok: false, error: "admin.error.invalidInput" } as const;

const idField = z.string().min(1).max(100);
const idList = z.array(idField).max(500);
const shortText = z.string().max(1000);
const longText = z.string().max(30_000);

/** Accepts Bangla (and Arabic-Indic) digits as well as ASCII ones, because the trainer may type either. */
function toAsciiDigits(value: string): string {
  return value
    .trim()
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

const wholeNumber = z
  .string()
  .transform(toAsciiDigits)
  .pipe(z.string().regex(/^\d{1,8}$/))
  .transform(Number);

// Only the title is needed to start a course; the rest is filled in on the edit page.
const createForm = z.object({
  title: shortText,
  summary: shortText.default(""),
  description: longText.default(""),
  priceBdt: wholeNumber.default(0),
});

const updateForm = z.object({
  title: shortText.optional(),
  summary: shortText.optional(),
  description: longText.optional(),
  priceBdt: wholeNumber.optional(),
  thumbnailUrl: z.string().max(2048).optional(),
  category: z.enum(["", ...CATEGORIES]).optional(),
  level: z.enum(LEVELS).optional(),
  instructorName: z.string().max(100).optional(),
  instructorTitle: z.string().max(150).optional(),
  instructorBio: z.string().max(1500).optional(),
  instructorImage: z.string().max(300).optional(),
  outcomes: z.string().max(3000).optional(),
  requirements: z.string().max(2000).optional(),
  coverTheme: wholeNumber.pipe(z.number().int().min(0).max(COVER_THEMES - 1)).optional(),
});

const moduleForm = z.object({ title: shortText });
const lessonForm = z.object({
  title: shortText,
  description: longText.optional(),
  durationMinutes: wholeNumber.optional(),
});
const quizForm = z.object({
  passPercent: wholeNumber.pipe(z.number().int().min(1).max(100)),
  timeLimitMin: wholeNumber.pipe(z.number().int().min(1).max(600)).optional(),
  negativePercent: wholeNumber.pipe(z.number().int().min(0).max(100)).optional(),
  questions: z.string().max(60_000),
});
const liveForm = z.object({
  title: shortText.pipe(z.string().trim().min(1)),
  description: z.string().max(2000).optional(),
  startsAt: z.string().max(40),
  durationMin: wholeNumber,
  capacity: wholeNumber,
  meetingUrl: z.string().max(2048),
});
const enrollForm = z.object({ email: z.string().max(254), courseId: idField });

/** Reads only the named fields; missing, empty-file or non-string entries become undefined. */
function pick(form: unknown, names: readonly string[]): Record<string, string> | null {
  if (!(form instanceof FormData)) return null;
  const out: Record<string, string> = {};
  for (const name of names) {
    const v = form.get(name);
    if (typeof v === "string") out[name] = v;
  }
  return out;
}

/** Empty optional inputs mean "not provided". */
function dropEmpty(fields: Record<string, string>, names: readonly string[]): Record<string, string> {
  const copy = { ...fields };
  for (const n of names) if (copy[n]?.trim() === "") delete copy[n];
  return copy;
}

function refreshAdmin(): void {
  revalidatePath("/admin", "layout");
  revalidatePath("/courses", "layout");
}

export async function createCourseAction(form: FormData): Promise<AdminCreateResult> {
  const admin = await requireAdmin();
  const fields = pick(form, ["title", "summary", "description", "priceBdt"]);
  if (!fields) return INVALID;
  const parsed = createForm.safeParse(dropEmpty(fields, ["summary", "description", "priceBdt"]));
  if (!parsed.success) return INVALID;
  return runAdminAction("createCourseAction", async () => {
    const course = await createCourse(parsed.data, admin.id);
    refreshAdmin();
    return { ok: true as const, id: course.id };
  });
}

export async function updateCourseAction(courseId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  const fields = pick(form, [
    "title",
    "summary",
    "description",
    "priceBdt",
    "thumbnailUrl",
    "category",
    "level",
    "instructorName",
    "instructorTitle",
    "instructorBio",
    "instructorImage",
    "outcomes",
    "requirements",
    "coverTheme",
  ]);
  if (!id.success || !fields) return INVALID;
  const parsed = updateForm.safeParse(dropEmpty(fields, ["priceBdt", "coverTheme"]));
  if (!parsed.success) return INVALID;
  // Known fields only: anything else in the form (status, slug, ...) is ignored.
  const { thumbnailUrl, ...rest } = parsed.data;
  const patch: Parameters<typeof updateCourse>[1] = { ...rest };
  if (thumbnailUrl !== undefined) patch.thumbnailUrl = thumbnailUrl.trim() === "" ? null : thumbnailUrl.trim();
  return runAdminAction("updateCourseAction", async () => {
    await updateCourse(id.data, patch, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function publishCourseAction(courseId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  if (!id.success) return INVALID;
  return runAdminAction("publishCourseAction", async () => {
    await publishCourse(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function unpublishCourseAction(courseId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  if (!id.success) return INVALID;
  return runAdminAction("unpublishCourseAction", async () => {
    await unpublishCourse(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function deleteCourseAction(courseId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteCourseAction", async () => {
    await deleteCourse(id.data, admin.id);
    // Not the whole admin layout: that would re-render the editor page of the course
    // that no longer exists. The client navigates to the list after a successful delete.
    revalidatePath("/admin");
    revalidatePath("/admin/courses");
    revalidatePath("/courses", "layout");
    return { ok: true as const };
  });
}

export async function addModuleAction(courseId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  const parsed = moduleForm.safeParse(pick(form, ["title"]));
  if (!id.success || !parsed.success) return INVALID;
  return runAdminAction("addModuleAction", async () => {
    await addModule(id.data, parsed.data.title, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function addLessonAction(moduleId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(moduleId);
  const fields = pick(form, ["title", "description", "durationMinutes"]);
  if (!id.success || !fields) return INVALID;
  const parsed = lessonForm.safeParse(dropEmpty(fields, ["description", "durationMinutes"]));
  if (!parsed.success) return INVALID;
  const { title, description, durationMinutes } = parsed.data;
  return runAdminAction("addLessonAction", async () => {
    await addLesson(
      id.data,
      {
        title,
        ...(description !== undefined ? { description } : {}),
        ...(durationMinutes !== undefined ? { durationSec: durationMinutes * 60 } : {}),
      },
      admin.id,
    );
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function reorderModulesAction(courseId: string, orderedIds: string[]): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  const ids = idList.safeParse(orderedIds);
  if (!id.success || !ids.success) return INVALID;
  return runAdminAction("reorderModulesAction", async () => {
    await reorderModules(id.data, ids.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function reorderLessonsAction(moduleId: string, orderedIds: string[]): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(moduleId);
  const ids = idList.safeParse(orderedIds);
  if (!id.success || !ids.success) return INVALID;
  return runAdminAction("reorderLessonsAction", async () => {
    await reorderLessons(id.data, ids.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function markOrderPaidAction(orderId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(orderId);
  if (!id.success) return INVALID;
  return runAdminAction("markOrderPaidAction", async () => {
    await markOrderPaid(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function cancelOrderAction(orderId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(orderId);
  if (!id.success) return INVALID;
  return runAdminAction("cancelOrderAction", async () => {
    await cancelOrder(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function enrollManuallyAction(form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = enrollForm.safeParse(pick(form, ["email", "courseId"]));
  if (!parsed.success) return INVALID;
  return runAdminAction("enrollManuallyAction", async () => {
    await enrollManually(parsed.data.email, parsed.data.courseId, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function saveQuizAction(lessonId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(lessonId);
  const fields = pick(form, ["passPercent", "timeLimitMin", "negativePercent", "questions"]);
  if (!fields) return INVALID;
  const parsed = quizForm.safeParse(dropEmpty(fields, ["timeLimitMin", "negativePercent"]));
  if (!id.success || !parsed.success) return INVALID;
  const questions = parseQuizText(parsed.data.questions);
  if (!questions) return { ok: false, error: "admin.error.quizFormat" };
  return runAdminAction("saveQuizAction", async () => {
    await saveQuiz(
      id.data,
      { passPercent: parsed.data.passPercent, timeLimitMin: parsed.data.timeLimitMin ?? null, negativePercent: parsed.data.negativePercent ?? 0, questions },
      admin.id,
    );
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function deleteQuizAction(lessonId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(lessonId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteQuizAction", async () => {
    await deleteQuiz(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function deleteVideoAction(lessonId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(lessonId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteVideoAction", async () => {
    await deleteVideo(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function retryVideoAction(lessonId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(lessonId);
  if (!id.success) return INVALID;
  return runAdminAction("retryVideoAction", async () => {
    await retryVideo(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

/** "2026-03-02T19:30" typed by the trainer is Bangladesh time (UTC+6, no daylight saving). */
function parseDhakaLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+06:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function createLiveSessionAction(courseId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  const fields = pick(form, ["title", "description", "startsAt", "durationMin", "capacity", "meetingUrl"]);
  if (!id.success || !fields) return INVALID;
  const parsed = liveForm.safeParse(dropEmpty(fields, ["description"]));
  const startsAt = parsed.success ? parseDhakaLocal(parsed.data.startsAt) : null;
  if (!parsed.success || !startsAt) return INVALID;
  const { title, description, durationMin, capacity, meetingUrl } = parsed.data;
  return runAdminAction("createLiveSessionAction", async () => {
    await createLiveSession(
      id.data,
      { title, ...(description !== undefined ? { description } : {}), startsAt, durationMin, capacity, meetingUrl },
      admin.id,
    );
    refreshAdmin();
    revalidatePath("/live");
    return { ok: true as const };
  });
}

export async function cancelLiveSessionAction(sessionId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(sessionId);
  if (!id.success) return INVALID;
  return runAdminAction("cancelLiveSessionAction", async () => {
    await cancelLiveSession(id.data, admin.id);
    refreshAdmin();
    revalidatePath("/live");
    return { ok: true as const };
  });
}

const lessonEditForm = z.object({
  title: shortText.pipe(z.string().trim().min(1)),
  description: longText.optional(),
  durationMinutes: wholeNumber.optional(),
});

export async function updateLessonAction(lessonId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(lessonId);
  const fields = pick(form, ["title", "description", "durationMinutes"]);
  if (!id.success || !fields) return INVALID;
  const parsed = lessonEditForm.safeParse(dropEmpty(fields, ["durationMinutes"]));
  if (!parsed.success) return INVALID;
  const { title, description, durationMinutes } = parsed.data;
  return runAdminAction("updateLessonAction", async () => {
    await updateLesson(
      id.data,
      {
        title,
        description: description?.trim() ? description : null,
        durationSec: durationMinutes !== undefined ? durationMinutes * 60 : null,
      },
      admin.id,
    );
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function deleteLessonAction(lessonId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(lessonId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteLessonAction", async () => {
    await deleteLesson(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function renameModuleAction(moduleId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(moduleId);
  const parsed = moduleForm.safeParse(pick(form, ["title"]));
  if (!id.success || !parsed.success) return INVALID;
  return runAdminAction("renameModuleAction", async () => {
    await renameModule(id.data, parsed.data.title, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function deleteModuleAction(moduleId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(moduleId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteModuleAction", async () => {
    await deleteModule(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

/** Saves the home page hero video (a video from the media library) and its thumbnail. An empty value removes it. */
export async function saveHeroVideoAction(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const raw = z.string().max(300).safeParse(form.get("video") ?? "");
  if (!raw.success) return INVALID;
  const value = raw.data.trim();
  if (value && !/^\/media\/[A-Za-z0-9]+(\?v=\d+)?$/.test(value)) return INVALID;
  // The thumbnail comes with the same form; a form without the field leaves the saved one alone.
  const thumb = form.has("heroImage") ? z.string().max(300).safeParse(form.get("heroImage") ?? "") : null;
  if (thumb && !thumb.success) return INVALID;
  const thumbnail = thumb?.success ? thumb.data.trim() : null;
  if (thumbnail && !/^\/media\/[A-Za-z0-9]+(\?v=\d+)?$/.test(thumbnail)) return INVALID;
  return runAdminAction("saveHeroVideoAction", async () => {
    await setSetting("hero.video", value);
    if (thumbnail !== null) await setSetting("hero.image", thumbnail);
    revalidatePath("/");
    refreshAdmin();
    return { ok: true as const };
  });
}

const mediaForm = z.object({ title: z.string().max(300), altText: z.string().max(600) });

/** Renames an image and edits its description. The file itself is replaced through the media API. */
export async function updateMediaAction(mediaId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(mediaId);
  const parsed = mediaForm.safeParse({ title: form.get("title") ?? "", altText: form.get("altText") ?? "" });
  if (!id.success || !parsed.success || parsed.data.title.trim() === "") return INVALID;
  return runAdminAction("updateMediaAction", async () => {
    await updateMedia(id.data, parsed.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

/** Deletes a library file; courses that used it fall back to their generated cover, and the home page to its defaults. */
export async function deleteMediaAction(mediaId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(mediaId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteMediaAction", async () => {
    await deleteMedia(id.data, admin.id);
    revalidatePath("/", "layout");
    return { ok: true as const };
  });
}

const optionalId = z
  .string()
  .max(100)
  .transform((v) => v.trim() || null);

const noticeForm = z.object({
  title: z.string().max(200),
  body: z.string().max(3000).default(""),
  kind: z.enum(NOTICE_KINDS),
  courseId: optionalId.default(""),
});

/** Posts a notice to the student dashboards. An empty course means every student sees it. */
export async function createNoticeAction(form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = noticeForm.safeParse(pick(form, ["title", "body", "kind", "courseId"]));
  if (!parsed.success || parsed.data.title.trim() === "") return INVALID;
  return runAdminAction("createNoticeAction", async () => {
    await createNotice(parsed.data, admin.id);
    refreshAdmin();
    revalidatePath("/dashboard", "layout");
    return { ok: true as const };
  });
}

export async function deleteNoticeAction(noticeId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(noticeId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteNoticeAction", async () => {
    await deleteNotice(id.data, admin.id);
    refreshAdmin();
    revalidatePath("/dashboard", "layout");
    return { ok: true as const };
  });
}

const assignmentForm = z.object({
  courseId: idField,
  title: z.string().max(200),
  instructions: z.string().max(10_000).default(""),
  maxScore: wholeNumber.default(100),
  dueAt: z.string().max(20).default(""),
});

export async function createAssignmentAction(form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = assignmentForm.safeParse(pick(form, ["courseId", "title", "instructions", "maxScore", "dueAt"]));
  if (!parsed.success || parsed.data.title.trim() === "") return INVALID;
  const dueAt = parsed.data.dueAt ? parseDhakaLocal(parsed.data.dueAt) : null;
  if (parsed.data.dueAt && !dueAt) return INVALID;
  const { courseId, title, instructions, maxScore } = parsed.data;
  return runAdminAction("createAssignmentAction", async () => {
    await createAssignment(courseId, { title, instructions, maxScore, dueAt }, admin.id);
    refreshAdmin();
    revalidatePath("/dashboard", "layout");
    return { ok: true as const };
  });
}

export async function deleteAssignmentAction(assignmentId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(assignmentId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteAssignmentAction", async () => {
    await deleteAssignment(id.data, admin.id);
    refreshAdmin();
    revalidatePath("/dashboard", "layout");
    return { ok: true as const };
  });
}

const gradeForm = z.object({ score: wholeNumber, feedback: z.string().max(5000).default("") });

export async function gradeSubmissionAction(submissionId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(submissionId);
  const parsed = gradeForm.safeParse(pick(form, ["score", "feedback"]));
  if (!id.success || !parsed.success) return INVALID;
  return runAdminAction("gradeSubmissionAction", async () => {
    await gradeSubmission(id.data, parsed.data.score, parsed.data.feedback, admin.id);
    refreshAdmin();
    revalidatePath("/dashboard", "layout");
    return { ok: true as const };
  });
}

const couponForm = z.object({
  code: z.string().max(40),
  kind: z.enum(["percent", "amount"]),
  value: wholeNumber,
  courseId: optionalId.default(""),
  maxUses: z.string().max(10).default(""),
  expiresAt: z.string().max(20).default(""),
});

export async function createCouponAction(form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = couponForm.safeParse(pick(form, ["code", "kind", "value", "courseId", "maxUses", "expiresAt"]));
  if (!parsed.success) return INVALID;
  const { code, kind, value, courseId } = parsed.data;
  const maxUses = parsed.data.maxUses.trim() ? wholeNumber.safeParse(parsed.data.maxUses) : null;
  const expiresAt = parsed.data.expiresAt ? parseDhakaLocal(parsed.data.expiresAt) : null;
  if ((maxUses && !maxUses.success) || (parsed.data.expiresAt && !expiresAt)) return INVALID;
  return runAdminAction("createCouponAction", async () => {
    await createCoupon(
      {
        code,
        percentOff: kind === "percent" ? value : null,
        amountOffBdt: kind === "amount" ? value : null,
        courseId,
        maxUses: maxUses && maxUses.success ? maxUses.data : null,
        expiresAt,
      },
      admin.id,
    );
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function setCouponActiveAction(couponId: string, active: boolean): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(couponId);
  if (!id.success || typeof active !== "boolean") return INVALID;
  return runAdminAction("setCouponActiveAction", async () => {
    await setCouponActive(id.data, active, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function deleteCouponAction(couponId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(couponId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteCouponAction", async () => {
    await deleteCoupon(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

/** Home page choices: which course the public site features, and the hero background image. */
export async function saveHomeSettingsAction(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const featured = z.string().max(100).safeParse(form.get("featuredCourse") ?? "");
  if (!featured.success) return INVALID;
  return runAdminAction("saveHomeSettingsAction", async () => {
    await setSetting("home.featuredCourse", featured.data);
    revalidatePath("/", "layout");
    return { ok: true as const };
  });
}

const contactForm = z.object({
  phone: z.string().max(40).transform(toAsciiDigits).pipe(z.union([z.literal(""), z.string().regex(/^\+?[\d\s-]{6,24}$/)])),
  email: z.string().max(254).transform((v) => v.trim()).pipe(z.union([z.literal(""), z.email()])),
  payment: z.string().max(1000),
});

/** How students reach the academy, and where they send the money. */
export async function saveContactAction(form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = contactForm.safeParse({ phone: form.get("phone") ?? "", email: form.get("email") ?? "", payment: form.get("payment") ?? "" });
  if (!parsed.success) return INVALID;
  return runAdminAction("saveContactAction", async () => {
    await saveContact(parsed.data, admin.id);
    revalidatePath("/", "layout");
    return { ok: true as const };
  });
}

export async function setLessonPreviewAction(lessonId: string, value: boolean): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(lessonId);
  if (!id.success || typeof value !== "boolean") return INVALID;
  return runAdminAction("setLessonPreviewAction", async () => {
    await setLessonPreview(id.data, value, admin.id);
    refreshAdmin();
    revalidatePath("/learn", "layout");
    return { ok: true as const };
  });
}

const deckForm = z.object({ cards: z.string().max(100_000) });

/** Replaces the course's flashcard deck with the "front | back" lines typed in the editor. */
export async function saveDeckAction(courseId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(courseId);
  const parsed = deckForm.safeParse(pick(form, ["cards"]));
  if (!id.success || !parsed.success) return INVALID;
  // An empty box clears the deck; anything else must be valid "front | back" lines.
  const cards = parsed.data.cards.trim() === "" ? [] : parseCardText(parsed.data.cards);
  if (!cards) return { ok: false, error: "admin.error.cardFormat" };
  return runAdminAction("saveDeckAction", async () => {
    await saveDeck(id.data, cards, admin.id);
    revalidatePath("/learn", "layout");
    return { ok: true as const };
  });
}

export async function resolveReportAction(reportId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(reportId);
  if (!id.success) return INVALID;
  return runAdminAction("resolveReportAction", async () => {
    await resolveReport(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function deleteReportAction(reportId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(reportId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteReportAction", async () => {
    await deleteReport(id.data, admin.id);
    refreshAdmin();
    return { ok: true as const };
  });
}

export async function setRequestStatusAction(requestId: string, status: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(requestId);
  const parsed = z.enum(REQUEST_STATUSES).safeParse(status);
  if (!id.success || !parsed.success) return INVALID;
  return runAdminAction("setRequestStatusAction", async () => {
    await setRequestStatus(id.data, parsed.data, admin.id);
    refreshAdmin();
    revalidatePath("/courses/request");
    return { ok: true as const };
  });
}

export async function deleteRequestAction(requestId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const id = idField.safeParse(requestId);
  if (!id.success) return INVALID;
  return runAdminAction("deleteRequestAction", async () => {
    await deleteRequest(id.data, admin.id);
    refreshAdmin();
    revalidatePath("/courses/request");
    return { ok: true as const };
  });
}
