import { createReadStream } from "node:fs";
import { appendFile, mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { videoRoot } from "@/server/video/storage";

// Library files (images and videos) sit next to the lesson videos, on the same named volume, so the
// server needs no new mount. A media id is a cuid or a random hex string: only letters and digits
// ever reach the file system.
//   media/<id>          the file itself
//   media/<id>.json     a video's details (length, preview sheet layout), written once the sheet is ready
//   media/<id>.sprite   the preview sheet: a grid of small frames, shown when you hover the seek bar
//   media/<id>.part     an upload in progress
const ID = /^[a-z0-9]{20,40}$/;

export function isMediaId(id: string): boolean {
  return ID.test(id);
}

export function mediaFilePath(id: string): string {
  if (!isMediaId(id)) throw new Error("invalid media id");
  return path.join(/*turbopackIgnore: true*/ videoRoot(), "media", id);
}
const sidecar = (id: string, ext: string) => `${mediaFilePath(id)}.${ext}`;
export const spritePath = (id: string) => sidecar(id, "sprite");
export const metaPath = (id: string) => sidecar(id, "json");
export const partPath = (id: string) => sidecar(id, "part");
export const tempPath = (id: string) => sidecar(id, "tmp");

export async function ensureMediaDir(): Promise<void> {
  await mkdir(path.join(/*turbopackIgnore: true*/ videoRoot(), "media"), { recursive: true });
}

export async function writeMediaFile(id: string, data: Buffer): Promise<void> {
  const target = mediaFilePath(id);
  await ensureMediaDir();
  // Write beside the target and rename, so a reader never sees half a file during a replace.
  const temp = `${target}.tmp`;
  await writeFile(temp, data);
  await rename(temp, target);
}

export async function readMediaFile(id: string): Promise<Buffer | null> {
  try {
    return await readFile(mediaFilePath(id));
  } catch {
    return null;
  }
}

/** Size in bytes of a stored file, or null when it is missing. */
export async function mediaSize(id: string): Promise<number | null> {
  try {
    return (await stat(mediaFilePath(id))).size;
  } catch {
    return null;
  }
}

/** A stream of bytes `start..end` (both included) of a stored file. */
export function openMediaStream(id: string, start: number, end: number) {
  return createReadStream(mediaFilePath(id), { start, end });
}

export async function removeSidecars(id: string): Promise<void> {
  await Promise.all([spritePath(id), metaPath(id), partPath(id), tempPath(id)].map((p) => rm(p, { force: true })));
}

export async function removeMediaFile(id: string): Promise<void> {
  await rm(mediaFilePath(id), { force: true });
  await removeSidecars(id);
}

// ---- uploads in pieces ----

/** Bytes received so far for an upload, or null when no such upload exists. */
export async function partSize(id: string): Promise<number | null> {
  try {
    return (await stat(partPath(id))).size;
  } catch {
    return null;
  }
}

export async function startPart(id: string): Promise<void> {
  await ensureMediaDir();
  await writeFile(partPath(id), Buffer.alloc(0));
}

export async function appendPart(id: string, data: Buffer): Promise<void> {
  await appendFile(partPath(id), data);
}

/** The first `n` bytes of an upload (enough to tell what kind of file it is). */
export async function readPartHead(id: string, n: number): Promise<Buffer> {
  const handle = await open(partPath(id), "r");
  try {
    const buf = Buffer.alloc(n);
    const { bytesRead } = await handle.read(buf, 0, n, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** Makes a finished upload the file of media `id` (replacing any earlier one). */
export async function promotePart(uploadId: string, id: string): Promise<void> {
  await rename(partPath(uploadId), mediaFilePath(id));
}

export async function removePart(id: string): Promise<void> {
  await rm(partPath(id), { force: true });
}
