import { randomBytes } from "node:crypto";
import { readdir, stat, rm } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { CourseError } from "@/server/courses/errors";
import { logUnexpected } from "@/server/log";
import { videoRoot } from "@/server/video/storage";
import { toItem, usageCount, type MediaItem } from "./service";
import { sniffImage } from "./sniff";
import { appendPart, isMediaId, mediaSize, partPath, partSize, promotePart, readPartHead, removePart, removeSidecars, startPart } from "./storage";
import { buildPreview, inspectVideo, repack } from "./video";

// Files of any size reach the library in pieces: the browser sends 4 MB at a time (the web server
// and Cloudflare both refuse big single requests), the server appends them to a ".part" file, and a
// last "finish" call checks what the file really is. There is no size limit besides the disk.

/** Must stay below nginx's client_max_body_size (5m). */
export const CHUNK_BYTES = 4 * 1024 * 1024;
const STALE_PART_MS = 24 * 60 * 60 * 1000;

function titleFromName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return (base || "File").slice(0, 120);
}

/** Removes uploads nobody finished (a closed tab, a lost connection). */
async function sweepStaleParts(): Promise<void> {
  const dir = path.join(/*turbopackIgnore: true*/ videoRoot(), "media");
  const names = await readdir(dir).catch(() => [] as string[]);
  for (const name of names) {
    if (!name.endsWith(".part")) continue;
    const file = path.join(/*turbopackIgnore: true*/ dir, name);
    const info = await stat(file).catch(() => null);
    if (info && Date.now() - info.mtimeMs > STALE_PART_MS) await rm(file, { force: true });
  }
}

/** Starts an upload and returns its id. */
export async function beginMediaUpload(): Promise<string> {
  const id = randomBytes(12).toString("hex");
  await startPart(id);
  void sweepStaleParts().catch(() => undefined);
  return id;
}

/** Appends one piece at `offset`. Sending the piece that was just stored again (a retry) is accepted. Returns the bytes received. */
export async function appendMediaChunk(uploadId: string, offset: number, data: Buffer): Promise<number> {
  if (!isMediaId(uploadId) || !Number.isInteger(offset) || offset < 0 || data.length === 0 || data.length > CHUNK_BYTES) throw new CourseError("INVALID_INPUT", "chunk");
  const size = await partSize(uploadId);
  if (size === null) throw new CourseError("NOT_FOUND", "upload");
  if (offset === size) {
    await appendPart(uploadId, data);
    return size + data.length;
  }
  if (offset + data.length === size) return size;
  throw new CourseError("INVALID_INPUT", "out of order");
}

/**
 * Looks at the finished upload and adds it to the library (or, with `replaceId`, swaps it in for that
 * file, keeping its id, name and every place that uses it). Images are kept as they are. Videos are
 * checked with ffprobe and repacked so browsers can play them while they download; a preview sheet for
 * the seek bar is built afterwards, in the background.
 */
export async function finishMediaUpload(uploadId: string, fileName: string, actorId: string, replaceId?: string): Promise<MediaItem> {
  if (!isMediaId(uploadId)) throw new CourseError("INVALID_INPUT", "upload");
  const size = await partSize(uploadId);
  if (size === null) throw new CourseError("NOT_FOUND", "upload");
  const name = fileName.slice(0, 200);
  try {
    if (size === 0) throw new CourseError("INVALID_INPUT", "unsupported");
    const existing = replaceId ? await db.media.findUnique({ where: { id: replaceId } }) : null;
    if (replaceId && (!isMediaId(replaceId) || !existing)) throw new CourseError("NOT_FOUND", "media");

    const image = sniffImage(await readPartHead(uploadId, 1024 * 1024));
    let id: string;
    let data: { mimeType: string; sizeBytes: number; width: number | null; height: number | null };
    let video: Awaited<ReturnType<typeof inspectVideo>> = null;
    if (image) {
      data = { mimeType: image.mime, sizeBytes: size, width: image.width, height: image.height };
      if (existing) {
        id = existing.id;
        await removeSidecars(id);
        await promotePart(uploadId, id);
      } else {
        id = (await db.media.create({ data: { title: titleFromName(name), fileName: name, ...data } })).id;
        try {
          await promotePart(uploadId, id);
        } catch (e) {
          await db.media.delete({ where: { id } }).catch(() => undefined);
          throw e;
        }
      }
    } else {
      video = await inspectVideo(partPath(uploadId));
      if (!video) throw new CourseError("INVALID_INPUT", "unsupported");
      const mimeType = video.container === "mp4" ? "video/mp4" : "video/webm";
      if (existing) {
        id = existing.id;
        await removeSidecars(id);
        await repackKeepPart(uploadId, id, video.container);
        data = { mimeType, sizeBytes: (await mediaSize(id)) ?? size, width: video.width, height: video.height };
      } else {
        const row = await db.media.create({ data: { title: titleFromName(name), fileName: name, mimeType, sizeBytes: size, width: video.width, height: video.height } });
        id = row.id;
        try {
          await repackKeepPart(uploadId, id, video.container);
        } catch (e) {
          await db.media.delete({ where: { id } }).catch(() => undefined);
          throw e;
        }
        data = { mimeType, sizeBytes: (await mediaSize(id)) ?? size, width: video.width, height: video.height };
      }
    }
    const row = await db.media.update({ where: { id }, data: { ...(existing ? { fileName: name } : {}), ...data } });
    await recordAudit({ actorId, action: existing ? "media.replace" : "media.create", entityType: "Media", entityId: id });
    if (video) {
      const info = video;
      void buildPreview(id, info).catch((e) => logUnexpected("media.preview", e));
    }
    return toItem(row, existing ? await usageCount(id) : 0);
  } finally {
    await removePart(uploadId);
  }
}

// The upload file is removed in `finally`, after the new file is in place.
async function repackKeepPart(uploadId: string, id: string, container: "mp4" | "webm"): Promise<void> {
  try {
    await repack(partPath(uploadId), id, container);
  } catch (e) {
    logUnexpected("media.repack", e);
    throw new CourseError("INVALID_INPUT", "unsupported");
  }
}
