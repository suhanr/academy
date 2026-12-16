import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createDecipheriv } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hlsDir, keyPath, uploadPath } from "@/server/video/storage";
import { processNextVideo } from "@/server/video/transcode";
import { appendChunk, beginUpload, finishUpload } from "@/server/video/upload";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

let dir: string;
let admin: { id: string };
let lessonId: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "academy-transcode-"));
  process.env.VIDEO_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  await resetDb();
  admin = await makeUser({ role: "ADMIN" });
  const course = await makeCourse();
  lessonId = (await db.lesson.findFirstOrThrow({ where: { module: { courseId: course.id } } })).id;
});

async function upload(bytes: Buffer): Promise<string> {
  const { videoId } = await beginUpload(lessonId, "clip.mp4", bytes.length, admin.id);
  const chunk = 64 * 1024;
  for (let i = 0; i * chunk < bytes.length; i++) await appendChunk(videoId, i, bytes.subarray(i * chunk, (i + 1) * chunk));
  await finishUpload(videoId, admin.id);
  return videoId;
}

describe.skipIf(!hasFfmpeg)("transcoder (real ffmpeg)", () => {
  it("makes AES-128 encrypted HLS that only the key can decrypt, then removes the original", async () => {
    const clip = path.join(dir, "src.mp4");
    execFileSync("ffmpeg", [
      "-loglevel", "error", "-y",
      "-f", "lavfi", "-i", "testsrc=size=640x360:rate=25:duration=14",
      "-f", "lavfi", "-i", "sine=frequency=440:duration=14",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", clip,
    ]);
    const videoId = await upload(await readFile(clip));

    expect(await processNextVideo()).toBe(true);
    expect(await processNextVideo()).toBe(false);

    const video = await db.video.findUniqueOrThrow({ where: { id: videoId } });
    expect(video).toMatchObject({ status: "READY", error: null });
    expect(video.durationSec).toBeGreaterThanOrEqual(13);
    expect((await db.lesson.findUniqueOrThrow({ where: { id: lessonId } })).durationSec).toBe(video.durationSec);
    expect(await stat(uploadPath(videoId)).catch(() => null)).toBeNull();

    const playlist = await readFile(path.join(hlsDir(videoId), "index.m3u8"), "utf8");
    expect(playlist).toContain('#EXT-X-KEY:METHOD=AES-128,URI="enc.key"');
    expect(playlist).not.toContain(dir); // no server path leaks into the playlist
    const files = await readdir(hlsDir(videoId));
    expect(files.filter((f) => f.endsWith(".ts")).length).toBeGreaterThanOrEqual(2);
    expect(files.sort()).toEqual(files.filter((f) => f === "index.m3u8" || /^seg\d+\.ts$/.test(f)).sort());

    // The first segment is ciphertext (not a transport stream); the DB key decrypts it.
    const seg = await readFile(path.join(hlsDir(videoId), "seg00000.ts"));
    expect(seg[0]).not.toBe(0x47);
    const key = Buffer.from(video.keyHex, "hex");
    expect(await readFile(keyPath(videoId))).toEqual(key);
    const iv = Buffer.alloc(16); // IV = media sequence number (0 for the first segment)
    const decrypted = createDecipheriv("aes-128-cbc", key, iv).update(seg);
    expect(decrypted[0]).toBe(0x47);
  }, 120_000);

  it("marks a file without video as FAILED with a readable reason and keeps the original for retry", async () => {
    const videoId = await upload(Buffer.from("this is definitely not a video file"));
    await processNextVideo();
    const video = await db.video.findUniqueOrThrow({ where: { id: videoId } });
    expect(video.status).toBe("FAILED");
    expect(video.error).toMatch(/no readable video stream/);
    expect(await stat(uploadPath(videoId))).toBeTruthy();
    expect(await stat(hlsDir(videoId)).catch(() => null)).toBeNull();
  }, 60_000);
});
