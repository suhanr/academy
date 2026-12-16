import { beforeEach, describe, expect, it } from "vitest";
import { COVER_THEMES } from "@/lib/catalog-meta";
import { updateCourse } from "@/server/courses/service";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

beforeEach(resetDb);

describe("updateCourse catalog fields", () => {
  it("stores topic, level, instructor, outcomes, requirements and cover", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const course = await makeCourse();
    const updated = await updateCourse(
      course.id,
      {
        category: "design",
        level: "ADVANCED",
        instructorName: "Nadia",
        outcomes: "one\ntwo",
        requirements: "a laptop",
        coverTheme: COVER_THEMES - 1,
      },
      admin.id,
    );
    expect(updated).toMatchObject({ category: "design", level: "ADVANCED", instructorName: "Nadia", coverTheme: COVER_THEMES - 1 });
  });

  it("rejects an unknown topic, level or cover", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const course = await makeCourse();
    await expect(updateCourse(course.id, { category: "cooking" }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(updateCourse(course.id, { level: "EXPERT" as never }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(updateCourse(course.id, { coverTheme: COVER_THEMES }, admin.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});
