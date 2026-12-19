import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { CourseError } from "@/server/courses/errors";
import { createMedia, deleteMedia, getMediaForServing, listMedia, replaceMedia, updateMedia } from "@/server/media/service";
import { readMediaFile } from "@/server/media/storage";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

function png(w: number, h: number, fill = 0): Buffer {
  const b = Buffer.alloc(48, fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

let dir = "";
let previous: string | undefined;

beforeAll(async () => {
  previous = process.env.VIDEO_DIR;
  dir = await mkdtemp(path.join(tmpdir(), "media-"));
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

describe("media library", () => {
  it("stores an image, lists it, and serves its bytes", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const item = await createMedia(png(640, 360), "My_cover-photo.png", admin.id);
    expect(item).toMatchObject({ title: "My cover photo", mimeType: "image/png", width: 640, height: 360, usedBy: 0 });
    expect(item.url).toMatch(new RegExp(`^/media/${item.id}\\?v=\\d+$`));
    expect((await listMedia()).map((i) => i.id)).toEqual([item.id]);
    expect(await listMedia("cover")).toHaveLength(1);
    expect(await listMedia("zzz")).toHaveLength(0);
    expect(item).toMatchObject({ kind: "image", durationSec: null });
    expect(await getMediaForServing(item.id)).toEqual({ mime: "image/png", size: 48 });
    expect((await readMediaFile(item.id))?.equals(png(640, 360))).toBe(true);
  });

  it("refuses files that are not images", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    await expect(createMedia(Buffer.from("<svg onload=alert(1)></svg>".padEnd(80)), "x.svg", admin.id)).rejects.toBeInstanceOf(CourseError);
    expect(await db.media.count()).toBe(0);
  });

  it("renames, and replacing the file keeps the id and the name", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const item = await createMedia(png(100, 50), "a.png", admin.id);
    const renamed = await updateMedia(item.id, { title: "  Banner  ", altText: " A banner " }, admin.id);
    expect(renamed).toMatchObject({ title: "Banner", altText: "A banner" });
    await expect(updateMedia(item.id, { title: "  ", altText: "" }, admin.id)).rejects.toBeInstanceOf(CourseError);
    const replaced = await replaceMedia(item.id, png(200, 100, 7), "b.png", admin.id);
    expect(replaced).toMatchObject({ id: item.id, title: "Banner", width: 200, height: 100 });
    expect((await readMediaFile(item.id))?.equals(png(200, 100, 7))).toBe(true);
    await expect(replaceMedia("nope", png(1, 1), "c.png", admin.id)).rejects.toBeInstanceOf(CourseError);
  });

  it("counts the courses that use an image, and deleting clears them and the file", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const item = await createMedia(png(100, 50), "a.png", admin.id);
    const course = await makeCourse();
    await db.course.update({ where: { id: course.id }, data: { thumbnailUrl: item.url, instructorImage: item.url } });
    expect((await listMedia())[0]?.usedBy).toBe(1);
    await deleteMedia(item.id, admin.id);
    const after = await db.course.findUniqueOrThrow({ where: { id: course.id } });
    expect(after.thumbnailUrl).toBeNull();
    expect(after.instructorImage).toBe("");
    expect(await getMediaForServing(item.id)).toBeNull();
    await expect(stat(path.join(dir, "media", item.id))).rejects.toThrow();
    await expect(deleteMedia(item.id, admin.id)).rejects.toBeInstanceOf(CourseError);
  });

  it("never reads a path outside the media folder", async () => {
    expect(await getMediaForServing("../../etc/passwd")).toBeNull();
    expect(await getMediaForServing("")).toBeNull();
  });
});
