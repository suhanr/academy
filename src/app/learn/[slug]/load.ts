import { notFound } from "next/navigation";
import { cache } from "react";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { getLearnCourse } from "@/server/learning/queries";

/** The signed-in viewer and the course of a classroom page; read once for the layout and the page together. */
export const loadClassroom = cache(async (rawSlug: string) => {
  const user = await requireUser();
  const slug = safeDecodeSlug(rawSlug);
  const course = slug === null ? null : await getLearnCourse(user, slug);
  if (!course) notFound();
  return { user, course, base: `/learn/${encodeURIComponent(course.slug)}` };
});
