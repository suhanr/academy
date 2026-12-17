import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isCategory, isLevel, splitLines, type CategoryKey, type LevelKey } from "@/lib/catalog-meta";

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
  category: string;
  level: LevelKey;
  instructorName: string;
  coverTheme: number;
  isDemo: boolean;
  /** Sum of the lesson lengths that have been entered, in seconds (0 when none). */
  totalDurationSec: number;
};

export type CourseDetail = CourseCard & {
  description: string;
  instructorTitle: string;
  instructorBio: string;
  instructorImage: string;
  outcomes: string[];
  requirements: string[];
  quizCount: number;
  modules: Array<{
    id: string;
    title: string;
    lessons: Array<{ id: string; title: string; durationSec: number | null; hasQuiz: boolean; isFreePreview: boolean }>;
  }>;
};

const cardSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  priceBdt: true,
  thumbnailUrl: true,
  category: true,
  level: true,
  instructorName: true,
  coverTheme: true,
  isDemo: true,
} as const;

const byPositionThenId = [{ position: "asc" }, { id: "asc" }] as const;

export type CatalogSort = "newest" | "priceAsc" | "priceDesc";
export type CatalogFilters = {
  q?: string;
  category?: string;
  level?: string;
  price?: string; // "free" | "paid"
  sort?: string;
};

export function normalizeFilters(raw: CatalogFilters): {
  q: string;
  category: CategoryKey | "";
  level: LevelKey | "";
  price: "" | "free" | "paid";
  sort: CatalogSort;
} {
  return {
    q: (raw.q ?? "").trim().slice(0, 100),
    category: isCategory(raw.category) ? raw.category : "",
    level: isLevel(raw.level) && raw.level !== "ALL" ? raw.level : "",
    price: raw.price === "free" || raw.price === "paid" ? raw.price : "",
    sort: raw.sort === "priceAsc" || raw.sort === "priceDesc" ? raw.sort : "newest",
  };
}

type Row = Prisma.CourseGetPayload<{
  select: typeof cardSelect & { modules: { select: { lessons: { select: { durationSec: true } } } } };
}>;

const listSelect = {
  ...cardSelect,
  modules: { select: { lessons: { select: { durationSec: true } } } },
} as const;

function toCard({ modules, ...card }: Row): CourseCard {
  const lessons = modules.flatMap((m) => m.lessons);
  return {
    ...card,
    lessonCount: lessons.length,
    totalDurationSec: lessons.reduce((sum, l) => sum + (l.durationSec ?? 0), 0),
  };
}

export async function listPublishedCourses(filters: CatalogFilters = {}): Promise<CourseCard[]> {
  const f = normalizeFilters(filters);
  const where: Prisma.CourseWhereInput = { status: "PUBLISHED" };
  if (f.q) {
    // Prisma passes the text to LIKE as is: escape the wildcards so "%" and "_" search for themselves.
    const q = f.q.replace(/[\\%_]/g, "\\$&");
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { summary: { contains: q, mode: "insensitive" } },
      { instructorName: { contains: q, mode: "insensitive" } },
    ];
  }
  if (f.category) where.category = f.category;
  if (f.level) where.level = f.level;
  if (f.price === "free") where.priceBdt = 0;
  if (f.price === "paid") where.priceBdt = { gt: 0 };
  const orderBy: Prisma.CourseOrderByWithRelationInput[] =
    f.sort === "priceAsc"
      ? [{ priceBdt: "asc" }, { createdAt: "desc" }]
      : f.sort === "priceDesc"
        ? [{ priceBdt: "desc" }, { createdAt: "desc" }]
        : [{ createdAt: "desc" }];
  const rows = await db.course.findMany({ where, orderBy: [...orderBy, { id: "asc" }], select: listSelect });
  return rows.map(toCard);
}

/** Per-category counts of published courses (home page chips and filter labels). */
export async function countByCategory(): Promise<Map<string, number>> {
  const rows = await db.course.groupBy({ by: ["category"], where: { status: "PUBLISHED" }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.category, r._count._all]));
}

/** Other published courses in the same category first, then the newest ones. */
export async function listRelatedCourses(course: { id: string; category: string }, limit = 3): Promise<CourseCard[]> {
  const rows = await db.course.findMany({
    where: { status: "PUBLISHED", id: { not: course.id } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: listSelect,
  });
  const cards = rows.map(toCard);
  const same = cards.filter((c) => course.category !== "" && c.category === course.category);
  const rest = cards.filter((c) => !same.includes(c));
  return [...same, ...rest].slice(0, limit);
}

/** `slug` must already be URL-decoded (the page decodes `params.slug`). */
export async function getPublishedCourseBySlug(slug: string): Promise<CourseDetail | null> {
  if (typeof slug !== "string" || slug === "") return null;
  const course = await db.course.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: {
      ...cardSelect,
      description: true,
      instructorTitle: true,
      instructorBio: true,
      instructorImage: true,
      outcomes: true,
      requirements: true,
      modules: {
        orderBy: [...byPositionThenId],
        select: {
          id: true,
          title: true,
          lessons: {
            orderBy: [...byPositionThenId],
            select: { id: true, title: true, durationSec: true, isFreePreview: true, quiz: { select: { id: true } } },
          },
        },
      },
    },
  });
  if (!course) return null;
  const { modules, outcomes, requirements, ...rest } = course;
  const lessons = modules.flatMap((m) => m.lessons);
  return {
    ...rest,
    level: rest.level,
    outcomes: splitLines(outcomes),
    requirements: splitLines(requirements, 8),
    lessonCount: lessons.length,
    totalDurationSec: lessons.reduce((sum, l) => sum + (l.durationSec ?? 0), 0),
    quizCount: lessons.filter((l) => l.quiz !== null).length,
    modules: modules.map((m) => ({
      id: m.id,
      title: m.title,
      lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, durationSec: l.durationSec, hasQuiz: l.quiz !== null, isFreePreview: l.isFreePreview })),
    })),
  };
}
