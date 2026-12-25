import { beforeEach, describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { makeCourse, resetDb } from "../helpers/db";

beforeEach(resetDb);

const at = (path: string) => new URL(path, env.APP_URL).href;

describe("sitemap.xml", () => {
  it("lists the public pages and the published courses, with full addresses", async () => {
    const course = await makeCourse({ status: "PUBLISHED" });
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    for (const path of ["/", "/courses", "/about", "/faq", "/terms", "/privacy", "/refund", "/verify"]) expect(urls).toContain(at(path));
    const { slug, updatedAt } = await db.course.findUniqueOrThrow({ where: { id: course.id } });
    expect(entries.find((e) => e.url === at(`/courses/${encodeURIComponent(slug)}`))?.lastModified).toEqual(updatedAt);
  });

  it("leaves out drafts, demo courses and everything behind a login", async () => {
    const draft = await makeCourse({ status: "DRAFT" });
    const demo = await makeCourse({ status: "PUBLISHED" });
    await db.course.update({ where: { id: demo.id }, data: { isDemo: true } });
    const urls = (await sitemap()).map((e) => e.url).join("\n");
    expect(urls).not.toContain(draft.slug);
    expect(urls).not.toContain(demo.slug);
    expect(urls).not.toMatch(/\/(admin|dashboard|learn|live|login)/);
  });
});

describe("robots.txt", () => {
  it("closes the portals, the classroom and the api, and names the sitemap", () => {
    const { rules, sitemap: map } = robots();
    expect(rules).toMatchObject({ userAgent: "*", disallow: expect.arrayContaining(["/admin", "/dashboard", "/learn", "/api/"]) });
    expect(map).toBe(at("/sitemap.xml"));
  });
});
