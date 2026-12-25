import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { parsePractice } from "@/lib/practice";
import { FLAGSHIP } from "@/server/demo/content";
import { seedDemoContent } from "@/server/demo/seed";
import { WORKSHEETS } from "@/server/demo/worksheets/files";
import { lessonFilePath, lessonFileSize } from "@/server/files/storage";
import { getFeaturedSlug } from "@/server/home/featured";
import { getSetting, setSetting } from "@/server/settings/service";
import { makeCourse, resetDb } from "../helpers/db";

const before = process.env.VIDEO_DIR;
let dir = "";
beforeEach(async () => {
  await resetDb();
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = await mkdtemp(path.join(os.tmpdir(), "academy-seed-"));
  process.env.VIDEO_DIR = dir;
});
afterAll(async () => {
  if (before === undefined) delete process.env.VIDEO_DIR;
  else process.env.VIDEO_DIR = before;
  await rm(dir, { recursive: true, force: true });
});

const storedFiles = () => readdir(path.join(dir, "files")).catch(() => [] as string[]);

describe("seeding the flagship course", () => {
  it("adds the whole course, published and featured", async () => {
    expect(await seedDemoContent()).toBe("seeded");
    const course = await db.course.findUniqueOrThrow({
      where: { slug: FLAGSHIP.slug },
      include: {
        modules: {
          orderBy: { position: "asc" },
          include: { lessons: { orderBy: { position: "asc" }, include: { quiz: { include: { questions: { orderBy: { position: "asc" } } } }, practice: true, files: true, video: true, liveSessions: true } } },
        },
      },
    });
    expect(course).toMatchObject({ status: "PUBLISHED", isDemo: false, sequential: true, priceBdt: 1500, category: "skills", level: "BEGINNER", instructorName: "", instructorBio: "" });
    expect(course.modules.map((m) => [m.title, m.subtitle])).toEqual(FLAGSHIP.modules.map((m) => [m.title, m.subtitle]));

    for (const [mi, m] of course.modules.entries()) {
      expect(m.lessons).toHaveLength(3);
      for (const [li, l] of m.lessons.entries()) {
        const source = FLAGSHIP.modules[mi]!.lessons[li]!;
        expect(l).toMatchObject({ title: source.title, description: source.description, body: source.body.trim(), blocks: source.blocks, durationSec: source.minutes * 60, isFreePreview: mi === 0 });
        expect(l.quiz?.questions.length ?? 0).toBe(source.quiz ? source.quiz.match(/^\* /gm)!.length : 0);
        if (source.practice) {
          expect(l.practice).toMatchObject({ kind: source.practice.kind, title: source.practice.title, hint: source.practice.hint });
          expect(parsePractice(l.practice!.kind, l.practice!.data)).not.toBeNull();
        } else expect(l.practice).toBeNull();
        // The trainer brings these.
        expect(l.video).toBeNull();
        expect(l.liveSessions).toHaveLength(0);

        expect(l.files).toHaveLength(source.file ? 1 : 0);
        for (const f of l.files) {
          const pdf = Buffer.from(WORKSHEETS[source.file!.worksheet], "base64");
          expect(f).toMatchObject({ title: source.file!.title, fileName: source.file!.fileName, mimeType: "application/pdf", sizeBytes: pdf.length });
          expect((await readFile(lessonFilePath(f.id))).equals(pdf)).toBe(true);
          expect(await lessonFileSize(f.id)).toBe(pdf.length);
        }
      }
    }
    expect(await getSetting("home.featuredCourse")).toBe(course.id);
  });

  it("runs once: a course the owner deleted stays deleted", async () => {
    expect(await seedDemoContent()).toBe("seeded");
    expect(await seedDemoContent()).toBe("skipped");
    expect(await db.course.count()).toBe(1);
    await db.course.deleteMany();
    expect(await seedDemoContent()).toBe("skipped");
    expect(await db.course.count()).toBe(0);
  });

  it("two simultaneous starts seed only once", async () => {
    const results = await Promise.all([seedDemoContent(), seedDemoContent()]);
    expect(results.sort()).toEqual(["seeded", "skipped"]);
    expect(await db.course.count()).toBe(1);
    expect(await storedFiles()).toHaveLength(3);
  });

  it("two processes running the script seed only once", async () => {
    const run = () => promisify(execFile)("npx", ["tsx", "scripts/seed-demo.ts"], { env: { ...process.env, VIDEO_DIR: dir } });
    const outputs = await Promise.all([run(), run()]);
    expect(outputs.map((o) => /added\./.test(o.stdout)).sort()).toEqual([false, true]);
    expect(await db.course.count()).toBe(1);
    expect(await db.lesson.count()).toBe(24);
    expect(await storedFiles()).toHaveLength(3);
  }, 60_000);

  it("leaves nothing behind when it fails, and works on the next start", async () => {
    // A file where the directory should be: writing the worksheets fails.
    const blocked = path.join(dir, "blocked");
    await writeFile(blocked, "");
    process.env.VIDEO_DIR = blocked;
    await expect(seedDemoContent()).rejects.toThrow();
    expect(await db.course.count()).toBe(0);
    expect(await db.siteFlag.count()).toBe(0);
    expect(await getSetting("home.featuredCourse")).toBe("");

    process.env.VIDEO_DIR = dir;
    expect(await seedDemoContent()).toBe("seeded");
    expect(await db.lesson.count()).toBe(24);
  });

  it("removes the files it already wrote when a later one fails", async () => {
    await expect(
      seedDemoContent(async (id, data) => {
        if ((await storedFiles()).length === 2) throw new Error("disk full");
        const { writeLessonFile } = await import("@/server/files/storage");
        await writeLessonFile(id, data);
      }),
    ).rejects.toThrow("disk full");
    expect(await storedFiles()).toEqual([]);
    expect(await db.course.count()).toBe(0);
  });

  it("keeps the course the owner put on the home page", async () => {
    const own = await makeCourse({ status: "PUBLISHED" });
    await setSetting("home.featuredCourse", own.id);
    expect(await seedDemoContent()).toBe("seeded");
    expect(await getSetting("home.featuredCourse")).toBe(own.id);
    expect(await getFeaturedSlug()).toBe(own.slug);
  });

  it("reaches sites that got the old demo courses, and leaves those alone", async () => {
    await db.siteFlag.create({ data: { key: "demo-content" } });
    const old = await makeCourse({ status: "PUBLISHED" });
    await db.course.update({ where: { id: old.id }, data: { isDemo: true } });
    expect(await seedDemoContent()).toBe("seeded");
    expect(await db.course.findUnique({ where: { id: old.id } })).toMatchObject({ status: "PUBLISHED", isDemo: true });
    expect(await getFeaturedSlug()).toBe(FLAGSHIP.slug);
  });

  it("does not touch a course that already uses its address", async () => {
    const own = await makeCourse({ title: "আমার নিজের কোর্স" });
    await db.course.update({ where: { id: own.id }, data: { slug: FLAGSHIP.slug } });
    expect(await seedDemoContent()).toBe("skipped");
    expect(await db.course.findMany({ select: { title: true } })).toEqual([{ title: "আমার নিজের কোর্স" }]);
    expect(await getSetting("home.featuredCourse")).toBe("");
  });
});
