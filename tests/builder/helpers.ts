import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "vitest";
import { getBuilderCourse } from "@/server/builder/course";
import type { BuilderCourse, BuilderModule } from "@/server/builder/model";

/** Points VIDEO_DIR at a fresh folder for the tests of this file. Returns a getter: it exists only once they run. */
export function withTempVideoDir(): () => string {
  let dir = "";
  const before = process.env.VIDEO_DIR;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "academy-builder-"));
    process.env.VIDEO_DIR = dir;
  });
  afterAll(async () => {
    if (before === undefined) delete process.env.VIDEO_DIR;
    else process.env.VIDEO_DIR = before;
    await rm(dir, { recursive: true, force: true });
  });
  return () => dir;
}

export async function load(courseId: string): Promise<BuilderCourse> {
  const course = await getBuilderCourse(courseId);
  if (!course) throw new Error("no course");
  return course;
}

/** "Module 1: Lesson 1, Lesson 2" per module, the way the trainer reads it. */
export const outline = (modules: BuilderModule[]): string[] => modules.map((m) => `${m.title}: ${m.lessons.map((l) => l.title).join(", ")}`);
