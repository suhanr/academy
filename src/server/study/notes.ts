import { db } from "@/lib/db";
import { requireLessonAccess, type Viewer } from "@/server/learning/access";
import { LearnError } from "@/server/learning/errors";

export const NOTE_LIMITS = { maxLength: 2000, perLesson: 200 } as const;

export type LessonNoteRow = { id: string; body: string; createdAt: Date };

export async function addNote(viewer: Viewer, lessonId: string, body: unknown): Promise<void> {
  const text = typeof body === "string" ? body.trim() : "";
  if (text === "" || text.length > NOTE_LIMITS.maxLength) throw new LearnError("INVALID_INPUT");
  await requireLessonAccess(viewer, lessonId);
  const count = await db.lessonNote.count({ where: { userId: viewer.id, lessonId } });
  if (count >= NOTE_LIMITS.perLesson) throw new LearnError("TOO_MANY");
  await db.lessonNote.create({ data: { userId: viewer.id, lessonId, body: text } });
}

/** Deletes one of the user's own notes; someone else's note id is simply "not found". */
export async function deleteNote(userId: string, noteId: string): Promise<void> {
  if (typeof noteId !== "string" || noteId.length === 0 || noteId.length > 64) throw new LearnError("NOT_FOUND");
  const { count } = await db.lessonNote.deleteMany({ where: { id: noteId, userId } });
  if (count === 0) throw new LearnError("NOT_FOUND", "note not found");
}

export async function listLessonNotes(userId: string, lessonId: string): Promise<LessonNoteRow[]> {
  return db.lessonNote.findMany({
    where: { userId, lessonId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, body: true, createdAt: true },
  });
}

export type NoteGroup = {
  courseSlug: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  notes: LessonNoteRow[];
};

/** Every note of the user, grouped by lesson, the most recently noted lessons first. */
export async function listAllNotes(userId: string): Promise<NoteGroup[]> {
  const rows = await db.lessonNote.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      body: true,
      createdAt: true,
      lesson: { select: { id: true, title: true, module: { select: { course: { select: { slug: true, title: true } } } } } },
    },
  });
  const groups = new Map<string, NoteGroup>();
  for (const r of rows) {
    const g = groups.get(r.lesson.id) ?? {
      courseSlug: r.lesson.module.course.slug,
      courseTitle: r.lesson.module.course.title,
      lessonId: r.lesson.id,
      lessonTitle: r.lesson.title,
      notes: [],
    };
    g.notes.push({ id: r.id, body: r.body, createdAt: r.createdAt });
    groups.set(r.lesson.id, g);
  }
  return [...groups.values()];
}
