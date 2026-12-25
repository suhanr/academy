import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { LESSON_FILE_TYPES, removeLessonFileData, writeLessonFile } from "@/server/files/storage";
import { parseQuizText } from "@/server/learning/quiz-text";
import { FLAGSHIP } from "./content";
import type { DemoLesson } from "./types";
import { WORKSHEETS } from "./worksheets/files";

// Not the "demo-content" key of the earlier demo courses: sites that already have those get the
// flagship too.
const FLAG = "flagship-course";

/**
 * Adds the flagship course once per database. A flag row records that it happened, so the course
 * stays deleted if the owner deletes it. Everything is one transaction, flag included: a second
 * process waits on the flag row and then skips, and a failed or killed start leaves nothing
 * behind, so the next start tries again. `writeFile` is replaced in tests only.
 */
export async function seedDemoContent(writeFile = writeLessonFile): Promise<"seeded" | "skipped"> {
  const written: string[] = [];
  try {
    return await db.$transaction(
      async (tx) => {
        const claimed = await tx.siteFlag.createMany({ data: [{ key: FLAG }], skipDuplicates: true });
        if (claimed.count === 0) return "skipped";
        if (await tx.course.findUnique({ where: { slug: FLAGSHIP.slug }, select: { id: true } })) return "skipped";

        const { modules, outcomes, requirements, ...facts } = FLAGSHIP;
        const course = await tx.course.create({
          data: { ...facts, outcomes: outcomes.join("\n"), requirements: requirements.join("\n"), sequential: true, isDemo: false, status: "PUBLISHED" },
          select: { id: true },
        });
        for (const [mi, m] of modules.entries()) {
          await tx.module.create({
            // The first module is the free preview.
            data: { courseId: course.id, title: m.title, subtitle: m.subtitle, position: mi, lessons: { create: m.lessons.map((l, li) => lessonData(l, li, mi === 0)) } },
          });
        }
        // The owner's own choice for the home page always wins.
        await tx.siteSetting.createMany({ data: [{ key: "home.featuredCourse", value: course.id }], skipDuplicates: true });

        // Last, because the disk does not roll back with the transaction.
        const sheets = new Map(modules.flatMap((m) => m.lessons).flatMap((l) => (l.file ? [[l.file.fileName, WORKSHEETS[l.file.worksheet]] as const] : [])));
        const files = await tx.lessonFile.findMany({ where: { lesson: { module: { courseId: course.id } } }, select: { id: true, fileName: true } });
        for (const f of files) {
          written.push(f.id);
          await writeFile(f.id, Buffer.from(sheets.get(f.fileName)!, "base64"));
        }
        return "seeded";
      },
      { maxWait: 15_000, timeout: 60_000 },
    );
  } catch (e) {
    await Promise.all(written.map((id) => removeLessonFileData(id).catch(() => {})));
    throw e;
  }
}

function lessonData(l: DemoLesson, position: number, isFreePreview: boolean): Prisma.LessonCreateWithoutModuleInput {
  return {
    title: l.title,
    description: l.description,
    body: l.body.trim(),
    blocks: l.blocks,
    durationSec: l.minutes * 60,
    position,
    isFreePreview,
    ...(l.quiz ? { quiz: { create: { passPercent: 60, questions: { create: quizData(l.title, l.quiz) } } } } : {}),
    ...(l.practice ? { practice: { create: { kind: l.practice.kind, title: l.practice.title, hint: l.practice.hint, data: l.practice.data } } } : {}),
    ...(l.file
      ? { files: { create: { title: l.file.title, fileName: l.file.fileName, mimeType: LESSON_FILE_TYPES.pdf!, sizeBytes: Buffer.byteLength(WORKSHEETS[l.file.worksheet], "base64") } } }
      : {}),
  };
}

function quizData(lesson: string, source: string) {
  const questions = parseQuizText(source);
  if (!questions) throw new Error(`the quiz of "${lesson}" is invalid`);
  return questions.map((q, position) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation ?? null, position }));
}
