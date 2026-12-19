import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { CourseError } from "@/server/courses/errors";
import { sniffImage } from "./sniff";
import { isMediaId, mediaSize, removeMediaFile, removeSidecars, writeMediaFile } from "./storage";
import { readVideoMeta, type VideoMeta } from "./video";

export type MediaItem = {
  id: string;
  title: string;
  altText: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  kind: "image" | "video";
  /** Length of a video in seconds, once it has been looked at. */
  durationSec: number | null;
  /** Site path with a version, so a replaced file is never shown from an old cache. */
  url: string;
  createdAt: string;
  /** How many courses use this file (cover or instructor photo), plus the home page settings. */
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

type Row = { id: string; title: string; altText: string; fileName: string; mimeType: string; sizeBytes: bigint | number; width: number | null; height: number | null; createdAt: Date; updatedAt: Date };

export async function usageCount(id: string): Promise<number> {
  const prefix = usagePrefix(id);
  const [courses, settings] = await Promise.all([
    db.course.count({ where: { OR: [{ thumbnailUrl: { startsWith: prefix } }, { instructorImage: { startsWith: prefix } }] } }),
    db.siteSetting.count({ where: { value: { startsWith: prefix } } }),
  ]);
  return courses + settings;
}

export const isVideoMime = (mime: string) => mime.startsWith("video/");

export function toItem(row: Row, usedBy: number, meta: VideoMeta | null = null): MediaItem {
  return {
    id: row.id,
    title: row.title,
    altText: row.altText,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: Number(row.sizeBytes),
    width: row.width,
    height: row.height,
    kind: isVideoMime(row.mimeType) ? "video" : "image",
    durationSec: meta ? Math.round(meta.durationSec) : null,
    url: mediaUrl(row.id, row.updatedAt),
    createdAt: row.createdAt.toISOString(),
    usedBy,
  };
}

export async function listMedia(query = "", kind?: "image" | "video"): Promise<MediaItem[]> {
  const q = query.trim().slice(0, 100);
  const search = q ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { fileName: { contains: q, mode: "insensitive" as const } }, { altText: { contains: q, mode: "insensitive" as const } }] } : {};
  const type = kind === "video" ? { mimeType: { startsWith: "video/" } } : kind === "image" ? { NOT: { mimeType: { startsWith: "video/" } } } : {};
  const rows = await db.media.findMany({
    where: { ...search, ...type },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 300,
  });
  const items: MediaItem[] = [];
  for (const row of rows) items.push(toItem(row, await usageCount(row.id), isVideoMime(row.mimeType) ? await readVideoMeta(row.id) : null));
  return items;
}

function checkImage(data: Buffer) {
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
  await removeSidecars(id);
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
  return toItem(row, await usageCount(id), isVideoMime(row.mimeType) ? await readVideoMeta(id) : null);
}

/** Deletes the file and clears it from every course and home page setting that used it (courses fall back to the generated cover). */
export async function deleteMedia(id: string, actorId: string): Promise<void> {
  if (!isMediaId(id)) throw new CourseError("NOT_FOUND", "media");
  const prefix = usagePrefix(id);
  await db.$transaction(async (tx) => {
    const existing = await tx.media.findUnique({ where: { id } });
    if (!existing) throw new CourseError("NOT_FOUND", "media");
    await tx.course.updateMany({ where: { thumbnailUrl: { startsWith: prefix } }, data: { thumbnailUrl: null } });
    await tx.course.updateMany({ where: { instructorImage: { startsWith: prefix } }, data: { instructorImage: "" } });
    await tx.siteSetting.deleteMany({ where: { value: { startsWith: prefix } } });
    await tx.media.delete({ where: { id } });
    await recordAudit({ actorId, action: "media.delete", entityType: "Media", entityId: id }, tx);
  });
  await removeMediaFile(id);
}

/** For the public /media/<id> route: the row's type and the bytes, or null. */
/** What the public file route needs: the type and size of a stored file. */
export async function getMediaForServing(id: string): Promise<{ mime: string; size: number } | null> {
  if (!isMediaId(id)) return null;
  const row = await db.media.findUnique({ where: { id }, select: { mimeType: true } });
  if (!row) return null;
  const size = await mediaSize(id);
  return size === null ? null : { mime: row.mimeType, size };
}

export type HeroVideo = {
  src: string;
  mime: string;
  durationSec: number | null;
  /** The preview sheet shown above the seek bar, once it has been built. */
  sprite: { url: string; interval: number; cols: number; rows: number; frames: number; tw: number; th: number } | null;
};

/** The video chosen for the home page, or null when none is set or the file is gone. */
export async function getHeroVideo(path: string): Promise<HeroVideo | null> {
  const id = /^\/media\/([a-z0-9]{20,40})(?:\?v=\d+)?$/.exec(path)?.[1];
  if (!id) return null;
  const row = await db.media.findUnique({ where: { id }, select: { mimeType: true, updatedAt: true } });
  if (!row || !isVideoMime(row.mimeType)) return null;
  const meta = await readVideoMeta(id);
  const url = mediaUrl(id, row.updatedAt);
  return {
    src: url,
    mime: row.mimeType,
    durationSec: meta ? meta.durationSec : null,
    sprite: meta?.sprite ? { url: `/media/${id}?sprite=1&v=${row.updatedAt.getTime()}`, ...meta.sprite } : null,
  };
}
