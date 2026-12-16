import { db } from "@/lib/db";

// Read-only public queries. Every query filters on status PUBLISHED and uses an
// explicit `select`, so only outline fields can ever leave this module (no
// video/asset fields, no timestamps, no status).

export type CourseCard = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  priceBdt: number;
  thumbnailUrl: string | null;
  lessonCount: number;
};

export type CourseDetail = CourseCard & {
  description: string;
  modules: Array<{
    id: string;
    title: string;
    lessons: Array<{ id: string; title: string; durationSec: number | null }>;
  }>;
};

const cardSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  priceBdt: true,
  thumbnailUrl: true,
} as const;

const byPositionThenId = [{ position: "asc" }, { id: "asc" }] as const;

export async function listPublishedCourses(): Promise<CourseCard[]> {
  const rows = await db.course.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { ...cardSelect, modules: { select: { _count: { select: { lessons: true } } } } },
  });
  return rows.map(({ modules, ...card }) => ({
    ...card,
    lessonCount: modules.reduce((sum, m) => sum + m._count.lessons, 0),
  }));
}

/** `slug` must already be URL-decoded (the page decodes `params.slug`). */
export async function getPublishedCourseBySlug(slug: string): Promise<CourseDetail | null> {
  if (typeof slug !== "string" || slug === "") return null;
  const course = await db.course.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: {
      ...cardSelect,
      description: true,
      modules: {
        orderBy: [...byPositionThenId],
        select: {
          id: true,
          title: true,
          lessons: {
            orderBy: [...byPositionThenId],
            select: { id: true, title: true, durationSec: true },
          },
        },
      },
    },
  });
  if (!course) return null;
  return {
    ...course,
    lessonCount: course.modules.reduce((sum, m) => sum + m.lessons.length, 0),
  };
}
