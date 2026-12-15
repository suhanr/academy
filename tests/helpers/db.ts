import type { Course, User } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Throws unless the database named in `url` ends with `_test`. Guards every
 * destructive test helper so a misconfigured DATABASE_URL can never wipe real data.
 */
export function assertTestDatabase(url: string | undefined): void {
  if (!url) throw new Error("DATABASE_URL is not set; refusing to touch the database");
  let name: string;
  try {
    name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  } catch {
    throw new Error("DATABASE_URL is not a valid URL; refusing to touch the database");
  }
  if (!name.endsWith("_test")) {
    throw new Error(
      `Refusing to run: database "${name}" does not end with "_test". Tests only run against a *_test database.`,
    );
  }
}

/** Truncates every table (cascade). Refuses to run outside a *_test database. */
export async function resetDb(): Promise<void> {
  assertTestDatabase(process.env.DATABASE_URL);
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

// Placeholder hash (not a real bcrypt digest); replaced by hashPassword() in Task 3.
const PLACEHOLDER_PASSWORD_HASH = "$2a$10$placeholderplaceholderplaceholderplaceholderplaceholde";

let userSeq = 0;
let courseSeq = 0;

export async function makeUser(
  over: Partial<{
    email: string;
    name: string;
    role: "STUDENT" | "ADMIN";
    verified: boolean;
    password: string;
  }> = {},
): Promise<User> {
  const n = ++userSeq;
  return db.user.create({
    data: {
      email: (over.email ?? `user${n}@example.com`).trim().toLowerCase(),
      name: over.name ?? `User ${n}`,
      passwordHash: PLACEHOLDER_PASSWORD_HASH, // over.password is honoured once Task 3 adds hashPassword
      role: over.role ?? "STUDENT",
      emailVerifiedAt: over.verified === false ? null : new Date(),
    },
  });
}

/** Creates a course with one module holding `lessons` lessons (default 2). */
export async function makeCourse(
  over: Partial<{
    title: string;
    priceBdt: number;
    status: "DRAFT" | "PUBLISHED";
    lessons: number;
  }> = {},
): Promise<Course> {
  const n = ++courseSeq;
  const lessonCount = over.lessons ?? 2;
  return db.course.create({
    data: {
      slug: `course-${n}-${Math.random().toString(36).slice(2, 8)}`,
      title: over.title ?? `Course ${n}`,
      summary: "Summary",
      description: "Description",
      priceBdt: over.priceBdt ?? 1000,
      status: over.status ?? "DRAFT",
      modules: {
        create: {
          title: "Module 1",
          position: 1,
          lessons: {
            create: Array.from({ length: lessonCount }, (_, i) => ({
              title: `Lesson ${i + 1}`,
              position: i + 1,
            })),
          },
        },
      },
    },
  });
}
