import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { LessonInfo, VideoInfo } from "./model";

type Row = {
  id: string;
  durationSec: number | null;
  text: boolean;
  questions: number;
  practice: boolean;
  files: number;
  live: number;
  students: number;
  status: VideoInfo["status"] | null;
  name: string | null;
  videoSec: number | null;
  error: string | null;
};

/** What every lesson of a course holds, in one query (the builder asks for whole courses). */
export async function courseInfo(courseId: string, client: Prisma.TransactionClient = db): Promise<Record<string, LessonInfo>> {
  const rows = await client.$queryRaw<Row[]>`
    SELECT l.id, l."durationSec",
      -- The second half is hasOldText() of the model.
      (l.body ~ '\\S' OR (cardinality(l.blocks) = 0 AND COALESCE(l.description, '') ~ '\\S')) AS text,
      (SELECT count(*) FROM "QuizQuestion" q WHERE q."quizId" = z.id)::int AS questions,
      (p.id IS NOT NULL) AS practice,
      (SELECT count(*) FROM "LessonFile" f WHERE f."lessonId" = l.id)::int AS files,
      (SELECT count(*) FROM "LiveSession" s WHERE s."lessonId" = l.id AND s.status = 'SCHEDULED')::int AS live,
      (SELECT count(DISTINCT u."userId") FROM (
        SELECT "userId" FROM "LessonProgress" WHERE "lessonId" = l.id
        UNION ALL SELECT "userId" FROM "LessonNote" WHERE "lessonId" = l.id
        UNION ALL SELECT "userId" FROM "LessonQuestion" WHERE "lessonId" = l.id
        UNION ALL SELECT "userId" FROM "LessonReport" WHERE "lessonId" = l.id
        UNION ALL SELECT "userId" FROM "QuizAttempt" WHERE "quizId" = z.id
        UNION ALL SELECT "userId" FROM "PracticeAttempt" WHERE "practiceId" = p.id
      ) u)::int AS students,
      v.status::text AS status, v."originalName" AS name, v."durationSec" AS "videoSec", v.error
    FROM "Lesson" l
    JOIN "Module" m ON m.id = l."moduleId"
    LEFT JOIN "Quiz" z ON z."lessonId" = l.id
    LEFT JOIN "Practice" p ON p."lessonId" = l.id
    LEFT JOIN "Video" v ON v."lessonId" = l.id
    WHERE m."courseId" = ${courseId}`;
  return Object.fromEntries(
    rows.map(({ id, status, name, videoSec, error, ...r }) => [id, { ...r, video: status ? { status, name: name ?? "", durationSec: videoSec, error } : null }]),
  );
}
