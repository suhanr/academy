"use server";

// Student study-tool actions (notes, questions, mistake reports, flashcards, course requests). Every export is
// a public HTTP endpoint: export ONLY async functions; `requireUser()` runs FIRST; the acting user
// always comes from the session; lesson/course access is re-checked on the server for every call.

import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/lib/i18n/en";
import { requireUser } from "@/server/auth/guards";
import { learnFailure } from "@/server/learning/result";
import { reviewCard } from "./flashcards";
import { addNote, deleteNote } from "./notes";
import { askQuestion } from "./questions";
import { reportLesson } from "./reports";
import { createCourseRequest } from "./requests";

export type StudyResult = { ok: true } | { ok: false; error: MessageKey };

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
    await addNote(user, lessonId, body);
    revalidatePath("/learn/[slug]", "layout");
    revalidatePath("/dashboard/notes");
    return { ok: true };
  } catch (e) {
    return learnFailure("addNoteAction", e);
  }
}

export async function deleteNoteAction(noteId: string): Promise<StudyResult> {
  const user = await requireUser();
  try {
    await deleteNote(user.id, noteId);
    revalidatePath("/learn/[slug]", "layout");
    revalidatePath("/dashboard/notes");
    return { ok: true };
  } catch (e) {
    return learnFailure("deleteNoteAction", e);
  }
}

export async function askQuestionAction(lessonId: string, body: string, positionSec: number | null): Promise<StudyResult> {
  const user = await requireUser();
  try {
    await askQuestion(user, lessonId, { body, positionSec });
    revalidatePath("/learn/[slug]", "layout");
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return learnFailure("askQuestionAction", e);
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
    return learnFailure("reportLessonAction", e);
  }
}

export async function reviewCardAction(cardId: string, grade: number): Promise<StudyResult> {
  const user = await requireUser();
  try {
    await reviewCard(user, cardId, grade);
    return { ok: true };
  } catch (e) {
    return learnFailure("reviewCardAction", e);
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
    return learnFailure("requestCourseAction", e);
  }
}
