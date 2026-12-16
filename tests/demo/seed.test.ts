import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { DEMO_COURSES } from "@/server/demo/content";
import { seedDemoContent } from "@/server/demo/seed";
import { parseQuizText } from "@/server/learning/quiz-text";
import { resetDb } from "../helpers/db";

beforeEach(resetDb);

describe("demo content", () => {
  it("every quiz in the demo data is valid", () => {
    for (const c of DEMO_COURSES) {
      for (const l of c.modules.flatMap((m) => m.lessons)) {
        if (l.quiz) expect(parseQuizText(l.quiz), `${c.slug}: ${l.title}`).not.toBeNull();
      }
    }
  });

  it("seeds published demo courses once, and deleted ones stay deleted", async () => {
    expect(await seedDemoContent()).toBe("seeded");
    const courses = await db.course.findMany({ select: { slug: true, isDemo: true, status: true } });
    expect(courses).toHaveLength(DEMO_COURSES.length);
    expect(courses.every((c) => c.isDemo && c.status === "PUBLISHED")).toBe(true);
    expect(await db.quiz.count()).toBeGreaterThan(0);

    await db.course.deleteMany();
    expect(await seedDemoContent()).toBe("skipped");
    expect(await db.course.count()).toBe(0);
  });

  it("two simultaneous starts seed only once", async () => {
    const results = await Promise.all([seedDemoContent(), seedDemoContent()]);
    expect(results.sort()).toEqual(["seeded", "skipped"]);
    expect(await db.course.count()).toBe(DEMO_COURSES.length);
  });
});
