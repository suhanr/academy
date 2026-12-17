"use server";

// Student study-tool actions (notes, mistake reports, flashcards, course requests). Every export is
// a public HTTP endpoint: export ONLY async functions; `requireUser()` runs FIRST; the acting user
// always comes from the session; lesson/course access is re-checked on the server for every call.

import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/lib/i18n/en";
import { requireUser } from "@/server/auth/guards";
import { requireLessonAccess } from "@/server/learning/access";
import { learnErrorKey } from "@/server/learning/error-key";
import { LearnError } from "@/server/learning/errors";
import { logUnexpected } from "@/server/log";
import { reviewCard } from "./flashcards";
import { addNote, deleteNote } from "./notes";
import { reportLesson } from "./reports";
import { createCourseRequest } from "./requests";

export type StudyResult = { ok: true } | { ok: false; error: MessageKey };

function fail(action: string, e: unknown): { ok: false; error: MessageKey } {
  if (!(e instanceof LearnError)) logUnexpected(action, e);
  return { ok: false, error: learnErrorKey(e) };
}

const INVALID = { ok: false, error: "learn.error.invalid" } as const;

function text(form: unknown, name: string): string | null {
  if (!(form instanceof FormData)) return null;
  const v = form.get(name);
  return typeof v === "string" ? v : null;
}

export async function addNoteAction(lessonId: string, form: FormData): Promise<StudyResult> {
  const user = await requireUser();
  const body = text(form, "body");
  if (body === null) return INVALID;
  try {
    const ref = await requireLessonAccess(user, lessonId);
    await addNote(user, lessonId, body);
    revalidatePath(`/learn/${ref.courseSlug}`, "layout");
    revalidatePath("/dashboard/notes");
    return { ok: true };
  } catch (e) {
    return fail("addNoteAction", e);
  }
}

export async function deleteNoteAction(noteId: string): Promise<StudyResult> {
  const user = await requireUser();
  try {
    await deleteNote(user.id, noteId);
    revalidatePath("/learn", "layout");
    revalidatePath("/dashboard/notes");
    return { ok: true };
  } catch (e) {
    return fail("deleteNoteAction", e);
  }
}

export async function reportLessonAction(lessonId: string, form: FormData): Promise<StudyResult> {
  const user = await requireUser();
  const message = text(form, "message");
  if (message === null) return INVALID;
  try {
    await reportLesson(user, lessonId, message);
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return fail("reportLessonAction", e);
  }
}

export async function reviewCardAction(cardId: string, grade: number): Promise<StudyResult> {
  const user = await requireUser();
  try {
    await reviewCard(user, cardId, grade);
    return { ok: true };
  } catch (e) {
    return fail("reviewCardAction", e);
  }
}

export async function requestCourseAction(form: FormData): Promise<StudyResult> {
  const user = await requireUser();
  const title = text(form, "title");
  const details = text(form, "details");
  if (title === null) return INVALID;
  try {
    await createCourseRequest(user.id, { title, details: details ?? "" });
    revalidatePath("/courses/request");
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return fail("requestCourseAction", e);
  }
}
