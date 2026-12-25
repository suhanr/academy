import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { videoRoot } from "@/server/video/storage";

// Lesson files (LessonFile rows) sit next to the videos on the same volume: files/<id>. Only the
// id, a cuid, reaches the file system; the name the student sees comes from the database.
const ID = /^[a-z0-9]{20,40}$/;

/** Students may download these. Anything a browser could run on this site is left out on purpose. */
export const LESSON_FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  zip: "application/zip",
};
export const MAX_LESSON_FILE_BYTES = 4 * 1024 * 1024;

export function lessonFilePath(id: string): string {
  if (!ID.test(id)) throw new Error("invalid lesson file id");
  return path.join(/*turbopackIgnore: true*/ videoRoot(), "files", id);
}

export async function writeLessonFile(id: string, data: Uint8Array): Promise<void> {
  const target = lessonFilePath(id);
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await writeFile(`${target}.tmp`, data, { mode: 0o600 });
  await rename(`${target}.tmp`, target);
}

export async function lessonFileSize(id: string): Promise<number | null> {
  return (await stat(lessonFilePath(id)).catch(() => null))?.size ?? null;
}

export async function removeLessonFileData(id: string): Promise<void> {
  await rm(lessonFilePath(id), { force: true });
}
