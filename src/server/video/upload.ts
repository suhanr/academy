import { randomBytes } from "node:crypto";
import { appendFile, stat } from "node:fs/promises";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { LearnError } from "@/server/learning/errors";
import { ensureDirs, keyPath, removeVideoFiles, uploadPath } from "./storage";

/** Must stay below nginx's client_max_body_size (5m) and Cloudflare's 100 MB request limit. */
export const CHUNK_BYTES = 4 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 2_000_000_000;

/** Starts (or restarts) the upload for a lesson; an earlier video of that lesson is replaced. */
export async function beginUpload(
  lessonId: string,
  originalName: string,
  sizeBytes: number,
  actorId: string,
): Promise<{ videoId: string }> {
  if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_VIDEO_BYTES) throw new LearnError("INVALID_INPUT", "size");
  const name = originalName.trim().slice(0, 200) || "video";
  await ensureDirs();

  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, select: { id: true } });
  if (!lesson) throw new LearnError("NOT_FOUND", "lesson not found");

  const previous = await db.video.findUnique({ where: { lessonId }, select: { id: true } });
  if (previous) {
    await db.video.delete({ where: { id: previous.id } });
    await removeVideoFiles(previous.id);
  }
  const video = await db.video.create({
    data: { lessonId, originalName: name, sizeBytes, keyHex: randomBytes(16).toString("hex") },
    select: { id: true },
  });
  await recordAudit({ actorId, action: "video.begin", entityType: "Lesson", entityId: lessonId, meta: { videoId: video.id } });
  return { videoId: video.id };
}

/**
 * Appends one chunk. Chunks must arrive in order; re-sending the chunk that was just stored (a
 * retry after a lost response) is accepted without writing it twice.
 */
export async function appendChunk(videoId: string, index: number, data: Buffer): Promise<{ nextChunk: number }> {
  if (!Number.isInteger(index) || index < 0 || data.length === 0 || data.length > CHUNK_BYTES) {
    throw new LearnError("INVALID_INPUT", "chunk");
  }
  const video = await db.video.findUnique({
    where: { id: videoId },
    select: { status: true, nextChunk: true, receivedBytes: true, sizeBytes: true },
  });
  if (!video) throw new LearnError("NOT_FOUND", "video not found");
  if (video.status !== "UPLOADING") throw new LearnError("VIDEO_STATE", "not uploading");
  if (index === video.nextChunk - 1) return { nextChunk: video.nextChunk };
  if (index !== video.nextChunk) throw new LearnError("VIDEO_STATE", "chunk out of order");
  if (video.receivedBytes + data.length > video.sizeBytes) throw new LearnError("INVALID_INPUT", "too much data");

  // Claim the slot first: only one request can move nextChunk from `index` to `index + 1`.
  const claimed = await db.video.updateMany({
    where: { id: videoId, status: "UPLOADING", nextChunk: index },
    data: { nextChunk: index + 1, receivedBytes: video.receivedBytes + data.length },
  });
  if (claimed.count !== 1) throw new LearnError("VIDEO_STATE", "chunk out of order");
  await appendFile(uploadPath(videoId), data, { mode: 0o600 });
  return { nextChunk: index + 1 };
}

/** Checks the whole file arrived and queues it for the transcoder. */
export async function finishUpload(videoId: string, actorId: string): Promise<void> {
  const video = await db.video.findUnique({
    where: { id: videoId },
    select: { status: true, sizeBytes: true, receivedBytes: true, lessonId: true },
  });
  if (!video) throw new LearnError("NOT_FOUND", "video not found");
  if (video.status !== "UPLOADING") throw new LearnError("VIDEO_STATE", "not uploading");
  if (video.receivedBytes !== video.sizeBytes) throw new LearnError("VIDEO_STATE", "incomplete");
  const onDisk = await stat(uploadPath(videoId)).catch(() => null);
  if (!onDisk || onDisk.size !== video.sizeBytes) throw new LearnError("VIDEO_STATE", "incomplete");
  await db.video.update({ where: { id: videoId }, data: { status: "PROCESSING", error: null } });
  await recordAudit({ actorId, action: "video.queue", entityType: "Lesson", entityId: video.lessonId, meta: { videoId } });
}

export async function deleteVideo(lessonId: string, actorId: string): Promise<void> {
  const video = await db.video.findUnique({ where: { lessonId }, select: { id: true } });
  if (!video) throw new LearnError("NOT_FOUND", "video not found");
  await db.video.delete({ where: { id: video.id } });
  await removeVideoFiles(video.id);
  await recordAudit({ actorId, action: "video.delete", entityType: "Lesson", entityId: lessonId, meta: { videoId: video.id } });
}

/** Sends a FAILED video back to the transcoder (the original upload is kept until success). */
export async function retryVideo(lessonId: string, actorId: string): Promise<void> {
  const video = await db.video.findUnique({ where: { lessonId }, select: { id: true, status: true } });
  if (!video) throw new LearnError("NOT_FOUND", "video not found");
  if (video.status !== "FAILED") throw new LearnError("VIDEO_STATE", "not failed");
  const onDisk = await stat(uploadPath(video.id)).catch(() => null);
  if (!onDisk) throw new LearnError("VIDEO_STATE", "original is gone; upload again");
  await db.video.update({ where: { id: video.id }, data: { status: "PROCESSING", error: null } });
  await recordAudit({ actorId, action: "video.retry", entityType: "Lesson", entityId: lessonId, meta: { videoId: video.id } });
}

export { keyPath };
