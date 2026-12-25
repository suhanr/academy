import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

// Asked at run time: the build knows neither the address of the site nor its courses.
export const dynamic = "force-dynamic";

const PAGES = ["/", "/courses", "/about", "/faq", "/courses/request", "/verify", "/terms", "/privacy", "/refund"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const courses = await db.course.findMany({
    where: { status: "PUBLISHED", isDemo: false },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { slug: true, updatedAt: true },
  });
  return [
    ...PAGES.map((path) => ({ url: new URL(path, env.APP_URL).href })),
    ...courses.map((c) => ({ url: new URL(`/courses/${encodeURIComponent(c.slug)}`, env.APP_URL).href, lastModified: c.updatedAt })),
  ];
}
