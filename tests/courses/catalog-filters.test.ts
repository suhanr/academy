import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { countByCategory, listPublishedCourses, listRelatedCourses, normalizeFilters } from "@/server/courses/catalog";
import { makeCourse, resetDb } from "../helpers/db";

beforeEach(resetDb);

describe("normalizeFilters", () => {
  it("drops anything that is not a known value", () => {
    expect(normalizeFilters({ q: "  hi  ", category: "nope", level: "ALL", price: "x", sort: "weird" })).toEqual({
      q: "hi",
      category: "",
      level: "",
      price: "",
      sort: "newest",
    });
    expect(normalizeFilters({ category: "tech", level: "ADVANCED", price: "free", sort: "priceAsc" })).toEqual({
      q: "",
      category: "tech",
      level: "ADVANCED",
      price: "free",
      sort: "priceAsc",
    });
  });
});

describe("listPublishedCourses filters", () => {
  it("filters by text, topic, level and price, and sorts by price", async () => {
    const a = await makeCourse({ title: "Prompt writing", priceBdt: 0, status: "PUBLISHED" });
    const b = await makeCourse({ title: "Freelance basics", priceBdt: 2000, status: "PUBLISHED" });
    const c = await makeCourse({ title: "Marketing deep dive", priceBdt: 900, status: "PUBLISHED" });
    await db.course.update({ where: { id: a.id }, data: { category: "tech", level: "BEGINNER" } });
    await db.course.update({ where: { id: b.id }, data: { category: "career", level: "BEGINNER", instructorName: "Nadia" } });
    await db.course.update({ where: { id: c.id }, data: { category: "business", level: "ADVANCED" } });

    const ids = async (f: Parameters<typeof listPublishedCourses>[0]) => (await listPublishedCourses(f)).map((x) => x.id);
    expect(await ids({ q: "PROMPT" })).toEqual([a.id]);
    expect(await ids({ q: "nadia" })).toEqual([b.id]);
    expect(await ids({ category: "career" })).toEqual([b.id]);
    expect(await ids({ level: "ADVANCED" })).toEqual([c.id]);
    expect(await ids({ price: "free" })).toEqual([a.id]);
    expect((await ids({ price: "paid" })).sort()).toEqual([b.id, c.id].sort());
    expect(await ids({ sort: "priceAsc" })).toEqual([a.id, c.id, b.id]);
    expect(await ids({ sort: "priceDesc" })).toEqual([b.id, c.id, a.id]);
    expect(await ids({ q: "zzz" })).toEqual([]);
  });

  it("never lists drafts, and counts topics of published courses only", async () => {
    const live = await makeCourse({ status: "PUBLISHED" });
    const draft = await makeCourse({ status: "DRAFT" });
    await db.course.updateMany({ where: { id: { in: [live.id, draft.id] } }, data: { category: "design" } });
    expect((await listPublishedCourses({ category: "design" })).map((x) => x.id)).toEqual([live.id]);
    expect((await countByCategory()).get("design")).toBe(1);
  });

  it("treats LIKE characters in the search text as plain text", async () => {
    await makeCourse({ title: "100% Python", status: "PUBLISHED" });
    await makeCourse({ title: "Other", status: "PUBLISHED" });
    expect(await listPublishedCourses({ q: "%" })).toHaveLength(1);
    expect(await listPublishedCourses({ q: "_" })).toHaveLength(0);
  });
});

describe("listRelatedCourses", () => {
  it("puts same-topic courses first and excludes the course itself", async () => {
    const main = await makeCourse({ status: "PUBLISHED" });
    const other = await makeCourse({ status: "PUBLISHED" });
    const same = await makeCourse({ status: "PUBLISHED" });
    await db.course.updateMany({ where: { id: { in: [main.id, same.id] } }, data: { category: "tech" } });
    const related = await listRelatedCourses({ id: main.id, category: "tech" });
    expect(related.map((c) => c.id)).toEqual([same.id, other.id]);
  });
});
