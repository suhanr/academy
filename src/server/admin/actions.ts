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
  publishCourse,
  reorderLessons,
  reorderModules,
  unpublishCourse,
  updateCourse,
} from "@/server/courses/service";
import { enrollManually } from "@/server/enrollment/service";
import { cancelOrder, markOrderPaid } from "@/server/payments/orders";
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

const createForm = z.object({
  title: shortText,
  summary: shortText,
  description: longText,
  priceBdt: wholeNumber,
});

const updateForm = z.object({
  title: shortText.optional(),
  summary: shortText.optional(),
  description: longText.optional(),
  priceBdt: wholeNumber.optional(),
  thumbnailUrl: z.string().max(2048).optional(),
});

const moduleForm = z.object({ title: shortText });
const lessonForm = z.object({
  title: shortText,
  description: longText.optional(),
  durationMinutes: wholeNumber.optional(),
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
  const parsed = createForm.safeParse(fields);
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
  const fields = pick(form, ["title", "summary", "description", "priceBdt", "thumbnailUrl"]);
  if (!id.success || !fields) return INVALID;
  const parsed = updateForm.safeParse(dropEmpty(fields, ["priceBdt"]));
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
