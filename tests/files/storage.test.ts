import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lessonFilePath, lessonFileSize, removeLessonFileData, writeLessonFile } from "@/server/files/storage";

let dir: string;
const before = process.env.VIDEO_DIR;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "academy-files-"));
  process.env.VIDEO_DIR = dir;
});
afterAll(async () => {
  if (before === undefined) delete process.env.VIDEO_DIR;
  else process.env.VIDEO_DIR = before;
  await rm(dir, { recursive: true, force: true });
});

describe("lesson file storage", () => {
  it("writes, measures and removes a file", async () => {
    const id = "c".repeat(25);
    await writeLessonFile(id, Buffer.from("হ্যালো"));
    expect(await readFile(lessonFilePath(id), "utf8")).toBe("হ্যালো");
    expect(await lessonFileSize(id)).toBe(Buffer.byteLength("হ্যালো"));
    await removeLessonFileData(id);
    expect(await lessonFileSize(id)).toBeNull();
  });
  it("refuses ids that are not plain letters and digits", () => {
    for (const bad of ["../../etc/passwd", "", "a/b", "A".repeat(25)]) expect(() => lessonFilePath(bad)).toThrow();
  });
});
