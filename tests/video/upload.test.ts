import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hlsDir, isStreamFile, isVideoId, keyPath, uploadPath } from "@/server/video/storage";
import { appendChunk, beginUpload, deleteVideo, finishUpload, MAX_VIDEO_BYTES, retryVideo } from "@/server/video/upload";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let dir: string;
let admin: { id: string };
let lessonId: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "academy-video-"));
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

describe("storage helpers", () => {
  it("accepts only database-shaped ids and known stream files", () => {
    expect(isVideoId("cm1abc2def3ghi4jkl5mno6pq")).toBe(true);
    for (const bad of ["", "../etc", "a/b", "UPPER", "short", "a".repeat(80), 5, null]) expect(isVideoId(bad)).toBe(false);
    for (const ok of ["index.m3u8", "seg00001.ts", "seg12.ts"]) expect(isStreamFile(ok)).toBe(true);
    for (const bad of ["enc.key", "../seg1.ts", "seg1.ts.bak", "index.m3u8/x", "SEG1.ts", ""]) expect(isStreamFile(bad)).toBe(false);
    expect(() => uploadPath("../x")).toThrow();
  });
});

describe("chunked upload", () => {
  it("assembles chunks in order and queues the video", async () => {
    const { videoId } = await beginUpload(lessonId, "lesson.mp4", 10, admin.id);
    expect((await db.video.findUniqueOrThrow({ where: { id: videoId } })).status).toBe("UPLOADING");
    await appendChunk(videoId, 0, Buffer.from("hello"));
    await appendChunk(videoId, 1, Buffer.from("world"));
    expect((await readFile(uploadPath(videoId))).toString()).toBe("helloworld");
    await finishUpload(videoId, admin.id);
    expect((await db.video.findUniqueOrThrow({ where: { id: videoId } })).status).toBe("PROCESSING");
  });

  it("accepts a retried chunk once, and rejects gaps and overflow", async () => {
    const { videoId } = await beginUpload(lessonId, "a.mp4", 6, admin.id);
    await appendChunk(videoId, 0, Buffer.from("abc"));
    await appendChunk(videoId, 0, Buffer.from("abc")); // lost response, retried
    await expect(appendChunk(videoId, 2, Buffer.from("x"))).rejects.toMatchObject({ code: "VIDEO_STATE" });
    await expect(appendChunk(videoId, 1, Buffer.from("defgh"))).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await appendChunk(videoId, 1, Buffer.from("def"));
    expect((await readFile(uploadPath(videoId))).toString()).toBe("abcdef");
  });

  it("refuses to finish an incomplete upload and rejects bad sizes", async () => {
    const { videoId } = await beginUpload(lessonId, "a.mp4", 6, admin.id);
    await appendChunk(videoId, 0, Buffer.from("abc"));
    await expect(finishUpload(videoId, admin.id)).rejects.toMatchObject({ code: "VIDEO_STATE" });
    await expect(beginUpload(lessonId, "a.mp4", 0, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(beginUpload(lessonId, "a.mp4", MAX_VIDEO_BYTES + 1, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(beginUpload("nope", "a.mp4", 5, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("a new upload replaces the old video and its files", async () => {
    const first = await beginUpload(lessonId, "a.mp4", 3, admin.id);
    await appendChunk(first.videoId, 0, Buffer.from("abc"));
    const second = await beginUpload(lessonId, "b.mp4", 3, admin.id);
    expect(await stat(uploadPath(first.videoId)).catch(() => null)).toBeNull();
    expect(await db.video.count()).toBe(1);
    expect((await db.video.findFirstOrThrow()).id).toBe(second.videoId);
  });

  it("generates a 128-bit key, and delete removes the row and files", async () => {
    const { videoId } = await beginUpload(lessonId, "a.mp4", 3, admin.id);
    expect((await db.video.findUniqueOrThrow({ where: { id: videoId } })).keyHex).toMatch(/^[0-9a-f]{32}$/);
    await appendChunk(videoId, 0, Buffer.from("abc"));
    await deleteVideo(lessonId, admin.id);
    expect(await db.video.count()).toBe(0);
    expect(await stat(uploadPath(videoId)).catch(() => null)).toBeNull();
    expect(await stat(hlsDir(videoId)).catch(() => null)).toBeNull();
    expect(await stat(keyPath(videoId)).catch(() => null)).toBeNull();
    await expect(deleteVideo(lessonId, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("retry only applies to failed videos whose original still exists", async () => {
    const { videoId } = await beginUpload(lessonId, "a.mp4", 3, admin.id);
    await expect(retryVideo(lessonId, admin.id)).rejects.toMatchObject({ code: "VIDEO_STATE" });
    await appendChunk(videoId, 0, Buffer.from("abc"));
    await db.video.update({ where: { id: videoId }, data: { status: "FAILED", error: "boom" } });
    await retryVideo(lessonId, admin.id);
    expect((await db.video.findUniqueOrThrow({ where: { id: videoId } })).status).toBe("PROCESSING");
  });
});
