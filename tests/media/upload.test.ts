import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { CourseError } from "@/server/courses/errors";
import { deleteMedia, getMediaForServing, listMedia } from "@/server/media/service";
import { appendMediaChunk, beginMediaUpload, finishMediaUpload } from "@/server/media/upload";
import { readVideoMeta } from "@/server/media/video";
import { makeUser, resetDb } from "../helpers/db";

function png(w: number, h: number, fill = 0): Buffer {
  const b = Buffer.alloc(48, fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

const hasFfmpeg = (() => {
  try {
    execFileSync(process.env.FFMPEG_PATH || "ffmpeg", ["-version"], { stdio: "ignore" });
    execFileSync(process.env.FFPROBE_PATH || "ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

let dir = "";
let previous: string | undefined;
beforeAll(async () => {
  previous = process.env.VIDEO_DIR;
  dir = await mkdtemp(path.join(tmpdir(), "media-up-"));
  process.env.VIDEO_DIR = dir;
});
afterAll(async () => {
  if (previous === undefined) delete process.env.VIDEO_DIR;
  else process.env.VIDEO_DIR = previous;
  await rm(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  await resetDb();
});

async function upload(data: Buffer, name: string, actorId: string, replaceId?: string, piece = 1000) {
  const id = await beginMediaUpload();
  for (let at = 0; at < data.length; at += piece) await appendMediaChunk(id, at, data.subarray(at, at + piece));
  return finishMediaUpload(id, name, actorId, replaceId);
}

describe("chunked media upload", () => {
  it("assembles an image from pieces, with no size limit", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const big = Buffer.concat([png(640, 360), Buffer.alloc(9 * 1024 * 1024, 3)]);
    const item = await upload(big, "Big_one.png", admin.id, undefined, 4 * 1024 * 1024);
    expect(item).toMatchObject({ kind: "image", title: "Big one", mimeType: "image/png", width: 640, height: 360, sizeBytes: big.length });
    expect(await getMediaForServing(item.id)).toEqual({ mime: "image/png", size: big.length });
    expect((await readFile(path.join(dir, "media", item.id))).equals(big)).toBe(true);
    expect(await db.media.count()).toBe(1);
  });

  it("accepts the same piece again, and refuses a gap", async () => {
    const id = await beginMediaUpload();
    expect(await appendMediaChunk(id, 0, Buffer.alloc(10, 1))).toBe(10);
    expect(await appendMediaChunk(id, 0, Buffer.alloc(10, 1))).toBe(10);
    expect(await appendMediaChunk(id, 10, Buffer.alloc(5, 2))).toBe(15);
    await expect(appendMediaChunk(id, 99, Buffer.alloc(5, 2))).rejects.toBeInstanceOf(CourseError);
    await expect(appendMediaChunk("nope", 0, Buffer.alloc(5))).rejects.toBeInstanceOf(CourseError);
    expect(existsSync(path.join(dir, "media", `${id}.part`))).toBe(true);
  });

  it("rejects an unsupported file and leaves nothing behind", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    await expect(upload(Buffer.from("<svg onload=alert(1)></svg>".padEnd(80)), "x.svg", admin.id)).rejects.toBeInstanceOf(CourseError);
    expect(await db.media.count()).toBe(0);
  });

  it("replaces an image, keeping its id", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const first = await upload(png(100, 50), "a.png", admin.id);
    const second = await upload(png(200, 100, 7), "b.png", admin.id, first.id);
    expect(second).toMatchObject({ id: first.id, width: 200, height: 100, fileName: "b.png" });
    expect(await db.media.count()).toBe(1);
    await expect(upload(png(1, 1), "c.png", admin.id, "nope")).rejects.toBeInstanceOf(CourseError);
  });

  it.skipIf(!hasFfmpeg)("accepts a video, repacks it, and builds a preview sheet; deleting clears the hero setting", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const clip = path.join(dir, "in.mp4");
    execFileSync(process.env.FFMPEG_PATH || "ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=15:duration=4", "-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "-y", clip]);
    const data = await readFile(clip);
    const item = await upload(data, "Intro_video.mp4", admin.id, undefined, 64 * 1024);
    expect(item).toMatchObject({ kind: "video", mimeType: "video/mp4", width: 320, height: 180, title: "Intro video" });
    expect((await stat(path.join(dir, "media", item.id))).size).toBeGreaterThan(0);

    // the preview sheet is built in the background
    let meta = null;
    for (let i = 0; i < 100 && !meta?.sprite; i++) {
      await new Promise((r) => setTimeout(r, 100));
      meta = await readVideoMeta(item.id);
    }
    expect(meta?.durationSec).toBeGreaterThan(3);
    expect(meta?.sprite?.frames).toBeGreaterThan(0);
    expect(existsSync(path.join(dir, "media", `${item.id}.sprite`))).toBe(true);

    expect((await listMedia("", "video")).map((i) => i.id)).toEqual([item.id]);
    expect(await listMedia("", "image")).toHaveLength(0);
    expect((await listMedia("", "video"))[0]?.durationSec).toBeGreaterThan(3);

    await db.siteSetting.create({ data: { key: "hero.video", value: `/media/${item.id}?v=1` } });
    expect((await listMedia())[0]?.usedBy).toBe(1);
    await deleteMedia(item.id, admin.id);
    expect(await db.siteSetting.count()).toBe(0);
    expect(existsSync(path.join(dir, "media", `${item.id}.sprite`))).toBe(false);
  }, 60_000);

  it("rejects a non-video, non-image file that looks like a video", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    await expect(upload(Buffer.alloc(5000, 7), "fake.mp4", admin.id)).rejects.toBeInstanceOf(CourseError);
    expect(await db.media.count()).toBe(0);
  });
});
