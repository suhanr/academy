import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { CourseError } from "@/server/courses/errors";
import { MAX_IMAGE_BYTES, sniffImage } from "./sniff";
import { isMediaId, readMediaFile, removeMediaFile, writeMediaFile } from "./storage";

export type MediaItem = {
  id: string;
  title: string;
  altText: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  /** Site path with a version, so a replaced file is never shown from an old cache. */
  url: string;
  createdAt: string;
  /** How many courses use this image (cover or instructor photo). */
  usedBy: number;
};

export function mediaUrl(id: string, updatedAt: Date): string {
  return `/media/${id}?v=${updatedAt.getTime()}`;
}

/** The part of a stored path that identifies the media row: "/media/<id>?v=1" -> "/media/<id>". */
const usagePrefix = (id: string) => `/media/${id}`;

function titleFromName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return (base || "Image").slice(0, 120);
}

type Row = { id: string; title: string; altText: string; fileName: string; mimeType: string; sizeBytes: number; width: number | null; height: number | null; createdAt: Date; updatedAt: Date };

async function usageCount(id: string): Promise<number> {
  const prefix = usagePrefix(id);
  return db.course.count({ where: { OR: [{ thumbnailUrl: { startsWith: prefix } }, { instructorImage: { startsWith: prefix } }] } });
}

function toItem(row: Row, usedBy: number): MediaItem {
  return {
    id: row.id,
    title: row.title,
    altText: row.altText,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    url: mediaUrl(row.id, row.updatedAt),
    createdAt: row.createdAt.toISOString(),
    usedBy,
  };
}

export async function listMedia(query = ""): Promise<MediaItem[]> {
  const q = query.trim().slice(0, 100);
  const rows = await db.media.findMany({
    where: q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { fileName: { contains: q, mode: "insensitive" } }, { altText: { contains: q, mode: "insensitive" } }] } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 300,
  });
  const items: MediaItem[] = [];
  for (const row of rows) items.push(toItem(row, await usageCount(row.id)));
  return items;
}

function checkImage(data: Buffer) {
  if (data.length > MAX_IMAGE_BYTES) throw new CourseError("INVALID_INPUT", "file too large");
  const info = sniffImage(data);
  if (!info) throw new CourseError("INVALID_INPUT", "not a supported image");
  return info;
}

export async function createMedia(data: Buffer, fileName: string, actorId: string): Promise<MediaItem> {
  const info = checkImage(data);
  const row = await db.media.create({
    data: { title: titleFromName(fileName), fileName: fileName.slice(0, 200), mimeType: info.mime, sizeBytes: data.length, width: info.width, height: info.height },
  });
  try {
    await writeMediaFile(row.id, data);
  } catch (e) {
    await db.media.delete({ where: { id: row.id } }).catch(() => undefined);
    throw e;
  }
  await recordAudit({ actorId, action: "media.create", entityType: "Media", entityId: row.id });
  return toItem(row, 0);
}

/** Swaps the file but keeps the id, title and alt text, so every place that shows it changes at once. */
export async function replaceMedia(id: string, data: Buffer, fileName: string, actorId: string): Promise<MediaItem> {
  if (!isMediaId(id)) throw new CourseError("NOT_FOUND", "media");
  const info = checkImage(data);
  const existing = await db.media.findUnique({ where: { id } });
  if (!existing) throw new CourseError("NOT_FOUND", "media");
  await writeMediaFile(id, data);
  const row = await db.media.update({
    where: { id },
    data: { fileName: fileName.slice(0, 200), mimeType: info.mime, sizeBytes: data.length, width: info.width, height: info.height },
  });
  await recordAudit({ actorId, action: "media.replace", entityType: "Media", entityId: id });
  return toItem(row, await usageCount(id));
}

export async function updateMedia(id: string, patch: { title: string; altText: string }, actorId: string): Promise<MediaItem> {
  const title = patch.title.trim().slice(0, 120);
  if (!isMediaId(id) || !title) throw new CourseError("INVALID_INPUT", "title");
  const existing = await db.media.findUnique({ where: { id } });
  if (!existing) throw new CourseError("NOT_FOUND", "media");
  const row = await db.media.update({ where: { id }, data: { title, altText: patch.altText.trim().slice(0, 300) } });
  await recordAudit({ actorId, action: "media.update", entityType: "Media", entityId: id });
  return toItem(row, await usageCount(id));
}

/** Deletes the image and clears it from every course that used it (they fall back to the generated cover). */
export async function deleteMedia(id: string, actorId: string): Promise<void> {
  if (!isMediaId(id)) throw new CourseError("NOT_FOUND", "media");
  const prefix = usagePrefix(id);
  await db.$transaction(async (tx) => {
    const existing = await tx.media.findUnique({ where: { id } });
    if (!existing) throw new CourseError("NOT_FOUND", "media");
    await tx.course.updateMany({ where: { thumbnailUrl: { startsWith: prefix } }, data: { thumbnailUrl: null } });
    await tx.course.updateMany({ where: { instructorImage: { startsWith: prefix } }, data: { instructorImage: "" } });
    await tx.media.delete({ where: { id } });
    await recordAudit({ actorId, action: "media.delete", entityType: "Media", entityId: id }, tx);
  });
  await removeMediaFile(id);
}

/** For the public /media/<id> route: the row's type and the bytes, or null. */
export async function readMedia(id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!isMediaId(id)) return null;
  const row = await db.media.findUnique({ where: { id }, select: { mimeType: true } });
  if (!row) return null;
  const data = await readMediaFile(id);
  return data ? { mime: row.mimeType, data } : null;
}
