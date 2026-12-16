import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { deleteLesson, deleteModule, renameModule, updateLesson } from "@/server/courses/service";
import { uploadPath } from "@/server/video/storage";
import { appendChunk, beginUpload } from "@/server/video/upload";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let dir: string;
let admin: { id: string };

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "academy-lessonedit-"));
  process.env.VIDEO_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  await resetDb();
  admin = await makeUser({ role: "ADMIN" });
});

describe("lesson and module editing", () => {
  it("updates only the given fields and audits it", async () => {
    const course = await makeCourse({ lessons: 1 });
    const lesson = await db.lesson.findFirstOrThrow({ where: { module: { courseId: course.id } } });
    const updated = await updateLesson(lesson.id, { title: "New title", description: "About", durationSec: 600 }, admin.id);
    expect(updated).toMatchObject({ title: "New title", description: "About", durationSec: 600 });
    const cleared = await updateLesson(lesson.id, { description: null, durationSec: null }, admin.id);
    expect(cleared).toMatchObject({ title: "New title", description: null, durationSec: null });
    expect(await db.auditLog.count({ where: { action: "lesson.update" } })).toBe(2);
    await expect(updateLesson(lesson.id, {}, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(updateLesson(lesson.id, { title: "  " }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(updateLesson("nope", { title: "x" }, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("deleting a lesson removes its video files, quiz and progress", async () => {
    const student = await makeUser();
    const course = await makeCourse({ lessons: 2 });
    const [first, second] = await db.lesson.findMany({ where: { module: { courseId: course.id } }, orderBy: { position: "asc" } });
    const { videoId } = await beginUpload(first!.id, "a.mp4", 3, admin.id);
    await appendChunk(videoId, 0, Buffer.from("abc"));
    await db.quiz.create({ data: { lessonId: first!.id } });
    await db.lessonProgress.create({ data: { userId: student.id, lessonId: first!.id, completedAt: new Date() } });

    await deleteLesson(first!.id, admin.id);
    expect(await db.lesson.count({ where: { id: first!.id } })).toBe(0);
    expect(await db.lesson.count({ where: { id: second!.id } })).toBe(1);
    expect(await db.video.count()).toBe(0);
    expect(await db.quiz.count()).toBe(0);
    expect(await db.lessonProgress.count()).toBe(0);
    expect(await stat(uploadPath(videoId)).catch(() => null)).toBeNull();
    await expect(deleteLesson(first!.id, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("renames and deletes a module with its lessons", async () => {
    const course = await makeCourse({ lessons: 2 });
    const mod = await db.module.findFirstOrThrow({ where: { courseId: course.id } });
    expect((await renameModule(mod.id, "Renamed", admin.id)).title).toBe("Renamed");
    await expect(renameModule(mod.id, "", admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await deleteModule(mod.id, admin.id);
    expect(await db.module.count()).toBe(0);
    expect(await db.lesson.count()).toBe(0);
    await expect(deleteModule(mod.id, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
