import { cache } from "react";
import { db } from "@/lib/db";
import { getPublishedCourseBySlug, type CourseDetail } from "@/server/courses/catalog";
import { getSetting } from "@/server/settings/service";

/**
 * The one course the public site puts forward. The owner picks it in /admin/settings; without a
 * pick (or when the pick is no longer published) it is the oldest published real course, then the
 * oldest published demo course. Cached per request: the header and the home page both ask.
 */
export const getFeaturedSlug = cache(async (): Promise<string | null> => {
  const picked = await getSetting("home.featuredCourse");
  if (picked) {
    const row = await db.course.findFirst({ where: { id: picked, status: "PUBLISHED", kind: "VIDEO" }, select: { slug: true } });
    if (row) return row.slug;
  }
  const row = await db.course.findFirst({
    where: { status: "PUBLISHED", kind: "VIDEO" },
    orderBy: [{ isDemo: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { slug: true },
  });
  return row?.slug ?? null;
});

export const getFeaturedCourse = cache(async (): Promise<CourseDetail | null> => {
  const slug = await getFeaturedSlug();
  return slug ? getPublishedCourseBySlug(slug) : null;
});
