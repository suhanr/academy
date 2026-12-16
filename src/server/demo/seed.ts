import { db } from "@/lib/db";
import { parseQuizText } from "@/server/learning/quiz-text";
import { DEMO_COURSES } from "./content";

const FLAG = "demo-content";

/**
 * Adds the demo courses once per database. A flag row records that it happened, so courses the
 * owner deletes later never come back. Safe to call from several processes at once.
 */
export async function seedDemoContent(): Promise<"seeded" | "skipped"> {
  // The flag insert is the lock: only the process that inserts it seeds.
  const claimed = await db.siteFlag.createMany({ data: [{ key: FLAG }], skipDuplicates: true });
  if (claimed.count === 0) return "skipped";
  try {
    for (const c of DEMO_COURSES) {
      const taken = await db.course.findUnique({ where: { slug: c.slug }, select: { id: true } });
      if (taken) continue;
      await db.$transaction(async (tx) => {
        const course = await tx.course.create({
          data: {
            slug: c.slug,
            title: c.title,
            summary: c.summary,
            description: c.description,
            priceBdt: c.priceBdt,
            category: c.category,
            level: c.level,
            coverTheme: c.coverTheme,
            instructorName: c.instructorName,
            instructorTitle: c.instructorTitle,
            instructorBio: c.instructorBio,
            outcomes: c.outcomes.join("\n"),
            requirements: c.requirements.join("\n"),
            isDemo: true,
            status: "PUBLISHED",
          },
        });
        for (const [mi, m] of c.modules.entries()) {
          const mod = await tx.module.create({ data: { courseId: course.id, title: m.title, position: mi } });
          for (const [li, l] of m.lessons.entries()) {
            const lesson = await tx.lesson.create({
              data: { moduleId: mod.id, title: l.title, description: l.text, durationSec: l.minutes * 60, position: li },
            });
            if (l.quiz) {
              const questions = parseQuizText(l.quiz);
              if (!questions) throw new Error(`demo quiz is invalid: ${l.title}`);
              const quiz = await tx.quiz.create({ data: { lessonId: lesson.id, passPercent: 60 } });
              await tx.quizQuestion.createMany({
                data: questions.map((q, position) => ({
                  quizId: quiz.id,
                  text: q.text,
                  options: q.options,
                  correctIndex: q.correctIndex,
                  explanation: q.explanation ?? null,
                  position,
                })),
              });
            }
          }
        }
      });
    }
  } catch (e) {
    // Let the next start try again instead of leaving a half-seeded site flagged as done.
    await db.siteFlag.deleteMany({ where: { key: FLAG } });
    throw e;
  }
  return "seeded";
}
