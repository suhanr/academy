import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { LessonBlockKind } from "@/lib/lesson-blocks";
import { parsePractice, type PracticeContent } from "@/lib/practice";
import { recordAudit } from "@/server/audit";
import { CourseError } from "@/server/courses/errors";
import { removeStoredFiles } from "@/server/courses/service";
import { LESSON_FILE_TYPES, MAX_LESSON_FILE_BYTES, writeLessonFile } from "@/server/files/storage";
import { deleteQuiz, getQuizForEdit, saveQuiz } from "@/server/learning/quiz";
import type { QuizQuestionInput } from "@/server/learning/quiz-text";
import { deleteVideo } from "@/server/video/upload";
import { fileKind } from "./file-type";
import { hasOldText } from "./model";

// The content behind a lesson's blocks, one lesson at a time. No role checks here: the guarded
// actions and routes do that.

export type QuizData = { passPercent: number; timeLimitMin: number | null; negativePercent: number; questions: QuizQuestionInput[] };
export type PracticeData = { title: string; hint: string; content: PracticeContent };
export type FileRow = { id: string; title: string; fileName: string; sizeBytes: number };
export type LiveRow = { id: string; title: string; startsAt: string; durationMin: number; capacity: number; meetingUrl: string; status: "SCHEDULED" | "CANCELLED"; booked: number };
/** `version` names the stored state an edit starts from, so two tabs cannot overwrite each other. */
export type Versioned<T> = { version: string; data: T };
export type LessonData = { text: Versioned<string>; quiz: Versioned<QuizData | null>; practice: Versioned<PracticeData | null>; files: FileRow[]; live: LiveRow[] };

export const MAX_LESSON_TEXT = 40_000;
export const MAX_LESSON_FILES = 20;

const digest = (value: unknown): string => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 20);
const versioned = <T>(data: T): Versioned<T> => ({ version: digest(data), data });

async function readText(lessonId: string): Promise<{ text: string; old: boolean } | null> {
  const l = await db.lesson.findUnique({ where: { id: lessonId }, select: { body: true, description: true, blocks: true } });
  if (!l) return null;
  const old = hasOldText(l);
  return { text: old ? l.description! : l.body, old };
}

async function readPractice(lessonId: string): Promise<PracticeData | null> {
  const p = await db.practice.findUnique({ where: { lessonId }, select: { kind: true, title: true, hint: true, data: true } });
  const content = p && parsePractice(p.kind, p.data);
  return p && content ? { title: p.title, hint: p.hint, content } : null;
}

export async function getLessonData(courseId: string, lessonId: string): Promise<LessonData> {
  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, module: { courseId } },
    select: {
      files: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, fileName: true, sizeBytes: true } },
      liveSessions: {
        orderBy: { startsAt: "desc" },
        select: { id: true, title: true, startsAt: true, durationMin: true, capacity: true, meetingUrl: true, status: true, _count: { select: { bookings: true } } },
      },
    },
  });
  if (!lesson) throw new CourseError("NOT_FOUND", "lesson not found");
  const [text, quiz, practice] = await Promise.all([readText(lessonId), getQuizForEdit(lessonId), readPractice(lessonId)]);
  return {
    text: versioned(text?.text ?? ""),
    quiz: versioned(quiz),
    practice: versioned(practice),
    files: lesson.files,
    live: lesson.liveSessions.map(({ _count, startsAt, ...s }) => ({ ...s, startsAt: dhakaLocal(startsAt), booked: _count.bookings })),
  };
}

/** "2026-03-02T19:30", the Bangladesh clock (UTC+6, no daylight saving) that the date field shows. */
function dhakaLocal(at: Date): string {
  return new Date(at.getTime() + 6 * 3_600_000).toISOString().slice(0, 16);
}

export const contentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("TEXT"), data: z.string().max(MAX_LESSON_TEXT) }),
  z.object({
    kind: z.literal("QUIZ"),
    data: z.object({
      passPercent: z.number(),
      timeLimitMin: z.number().nullable(),
      negativePercent: z.number(),
      questions: z.array(z.object({ text: z.string().trim(), options: z.array(z.string().trim()), correctIndex: z.number(), explanation: z.string().trim().optional() })),
    }),
  }),
  z.object({
    kind: z.literal("PRACTICE"),
    data: z.object({ title: z.string().trim().min(1).max(500), hint: z.string().trim().max(500), content: z.object({ kind: z.string(), data: z.unknown() }) }),
  }),
]);
export type ContentInput = z.input<typeof contentSchema>;

/**
 * Saves the text, quiz or practice of a lesson and returns its new version. Refused with CONFLICT
 * when the stored content is no longer the one the edit started from; saving what is already
 * stored is fine (a repeat after a lost answer). Quiz and practice keep their row, and with it
 * every student's passed attempt.
 */
export async function saveContent(lessonId: string, version: string, input: ContentInput, actorId: string): Promise<{ version: string }> {
  const parsed = contentSchema.safeParse(input);
  if (!parsed.success) throw new CourseError("INVALID_INPUT", "content");
  const { kind, data } = parsed.data;
  const text = await readText(lessonId);
  if (!text) throw new CourseError("NOT_FOUND", "lesson not found");

  if (kind === "TEXT") {
    const next = digest(data);
    if (next === digest(text.text) && !text.old) return { version: next };
    if (version !== digest(text.text)) throw new CourseError("CONFLICT", "text changed");
    await db.$transaction(async (tx) => {
      await tx.lesson.update({ where: { id: lessonId }, data: { body: data, ...(text.old ? { description: null } : {}) } });
      await recordAudit({ actorId, action: "lesson.update", entityType: "Lesson", entityId: lessonId, meta: { fields: ["body"] } }, tx);
    });
    return { version: next };
  }

  if (kind === "QUIZ") {
    const quiz: QuizData = { ...data, questions: data.questions.map(({ explanation, ...q }) => ({ ...q, ...(explanation ? { explanation } : {}) })) };
    const stored = digest(await getQuizForEdit(lessonId));
    if (digest(quiz) === stored) return { version: stored };
    if (version !== stored) throw new CourseError("CONFLICT", "quiz changed");
    await saveQuiz(lessonId, quiz, actorId);
    return { version: digest(await getQuizForEdit(lessonId)) };
  }

  const content = parsePractice(data.content.kind, data.content.data);
  if (!content) throw new CourseError("INVALID_INPUT", "practice");
  const practice: PracticeData = { title: data.title, hint: data.hint, content };
  const stored = digest(await readPractice(lessonId));
  if (digest(practice) === stored) return { version: stored };
  if (version !== stored) throw new CourseError("CONFLICT", "practice changed");
  const row = { kind: content.kind, title: data.title, hint: data.hint, data: content.data as Prisma.InputJsonValue };
  await db.$transaction(async (tx) => {
    await tx.practice.upsert({ where: { lessonId }, create: { lessonId, ...row }, update: row });
    await recordAudit({ actorId, action: "practice.save", entityType: "Lesson", entityId: lessonId, meta: { kind: content.kind } }, tx);
  });
  return { version: digest(await readPractice(lessonId)) };
}

/** Deletes what a block holds. Live classes are only untied: they stay in the course's own list. */
export async function clearBlock(lessonId: string, kind: LessonBlockKind, actorId: string): Promise<void> {
  if (kind === "VIDEO") {
    await forgetVideoLength(lessonId);
    return deleteVideo(lessonId, actorId);
  }
  if (kind === "QUIZ") return deleteQuiz(lessonId, actorId);
  const files = await db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUnique({ where: { id: lessonId }, select: { body: true, description: true, blocks: true, files: { select: { id: true } } } });
    if (!lesson) throw new CourseError("NOT_FOUND", "lesson not found");
    if (kind === "TEXT") await tx.lesson.update({ where: { id: lessonId }, data: { body: "", ...(hasOldText(lesson) ? { description: null } : {}) } });
    if (kind === "PRACTICE") await tx.practice.deleteMany({ where: { lessonId } });
    if (kind === "LIVE") await tx.liveSession.updateMany({ where: { lessonId }, data: { lessonId: null } });
    if (kind === "FILE") await tx.lessonFile.deleteMany({ where: { lessonId } });
    await recordAudit({ actorId, action: "lesson.clear", entityType: "Lesson", entityId: lessonId, meta: { block: kind } }, tx);
    return kind === "FILE" ? lesson.files.map((f) => f.id) : [];
  });
  await removeStoredFiles({ videos: [], lessonFiles: files });
}

/** A length that was read from the video goes with that video; one the trainer typed stays. */
export async function forgetVideoLength(lessonId: string): Promise<void> {
  const video = await db.video.findUnique({ where: { lessonId }, select: { durationSec: true } });
  if (video?.durationSec) await db.lesson.updateMany({ where: { id: lessonId, durationSec: video.durationSec }, data: { durationSec: null } });
}

/** Sets a lesson's length; null goes back to the length of its video. Returns the length in seconds. */
export async function setLessonMinutes(lessonId: string, minutes: number | null, actorId: string): Promise<number | null> {
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) throw new CourseError("INVALID_INPUT", "minutes");
  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, select: { video: { select: { durationSec: true } } } });
  if (!lesson) throw new CourseError("NOT_FOUND", "lesson not found");
  const durationSec = minutes === null ? (lesson.video?.durationSec ?? null) : minutes * 60;
  await db.lesson.update({ where: { id: lessonId }, data: { durationSec } });
  await recordAudit({ actorId, action: "lesson.update", entityType: "Lesson", entityId: lessonId, meta: { fields: ["durationSec"] } });
  return durationSec;
}

const fileSelect = { id: true, title: true, fileName: true, sizeBytes: true } as const;

/** Adds a file to a lesson after checking what it really is, whatever its name says. */
export async function addLessonFile(lessonId: string, originalName: string, bytes: Buffer, actorId: string): Promise<FileRow> {
  const fileName = originalName.normalize("NFC").replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(-200);
  const ext = fileKind(fileName, bytes);
  if (!ext || bytes.length > MAX_LESSON_FILE_BYTES) throw new CourseError("INVALID_INPUT", "file type or size");
  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, select: { _count: { select: { files: true } } } });
  if (!lesson) throw new CourseError("NOT_FOUND", "lesson not found");
  if (lesson._count.files >= MAX_LESSON_FILES) throw new CourseError("INVALID_INPUT", "too many files");
  const row = await db.lessonFile.create({
    data: {
      lessonId,
      title: fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 150) || fileName,
      fileName,
      mimeType: LESSON_FILE_TYPES[ext]!,
      sizeBytes: bytes.length,
      position: lesson._count.files,
    },
    select: fileSelect,
  });
  try {
    await writeLessonFile(row.id, bytes);
  } catch (e) {
    await db.lessonFile.delete({ where: { id: row.id } }).catch(() => undefined);
    throw e;
  }
  await recordAudit({ actorId, action: "file.add", entityType: "Lesson", entityId: lessonId, meta: { fileId: row.id } });
  return row;
}

/** The lesson a file belongs to: the change log names it, also after the file is gone. */
async function lessonOf(fileId: string): Promise<string> {
  const file = await db.lessonFile.findUnique({ where: { id: fileId }, select: { lessonId: true } });
  if (!file) throw new CourseError("NOT_FOUND", "file not found");
  return file.lessonId;
}

export async function renameLessonFile(fileId: string, title: string, actorId: string): Promise<void> {
  const name = title.trim();
  if (name === "" || name.length > 150) throw new CourseError("INVALID_INPUT", "title");
  const lessonId = await lessonOf(fileId);
  await db.lessonFile.updateMany({ where: { id: fileId }, data: { title: name } });
  await recordAudit({ actorId, action: "file.rename", entityType: "Lesson", entityId: lessonId, meta: { fileId } });
}

export async function deleteLessonFile(fileId: string, actorId: string): Promise<void> {
  const lessonId = await lessonOf(fileId);
  await db.lessonFile.deleteMany({ where: { id: fileId } });
  await recordAudit({ actorId, action: "file.delete", entityType: "Lesson", entityId: lessonId, meta: { fileId } });
  await removeStoredFiles({ videos: [], lessonFiles: [fileId] });
}
