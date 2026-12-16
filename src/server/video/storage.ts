import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/** Ids come from the database (cuid), but they end up in file paths, so check them again. */
const ID_PATTERN = /^[a-z0-9]{10,40}$/;
const SEGMENT_PATTERN = /^seg\d{1,8}\.ts$/;

export function isVideoId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

/** The only file names the stream route may serve from an HLS directory. */
export function isStreamFile(name: string): boolean {
  return name === "index.m3u8" || SEGMENT_PATTERN.test(name);
}

export function videoRoot(): string {
  // process.env first: read at call time so tests can point it at a temp directory.
  return process.env.VIDEO_DIR || env.VIDEO_DIR || (env.NODE_ENV === "production" ? "/data/videos" : path.join(process.cwd(), ".data", "videos"));
}

function assertId(id: string): void {
  if (!isVideoId(id)) throw new Error("invalid video id");
}

export function uploadPath(id: string): string {
  assertId(id);
  return path.join(videoRoot(), "uploads", `${id}.part`);
}

export function hlsDir(id: string): string {
  assertId(id);
  return path.join(videoRoot(), "hls", id);
}

export function keyPath(id: string): string {
  assertId(id);
  return path.join(videoRoot(), "keys", `${id}.key`);
}

export async function ensureDirs(): Promise<void> {
  const root = videoRoot();
  await Promise.all(["uploads", "hls", "keys"].map((d) => mkdir(path.join(/*turbopackIgnore: true*/ root, d), { recursive: true, mode: 0o700 })));
}

/** Removes everything stored for a video (idempotent). */
export async function removeVideoFiles(id: string): Promise<void> {
  await Promise.all([
    rm(uploadPath(id), { force: true }),
    rm(hlsDir(id), { recursive: true, force: true }),
    rm(keyPath(id), { force: true }),
  ]);
}
