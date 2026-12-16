import Link from "next/link";
import { notFound } from "next/navigation";
import { LearnActionButton } from "@/components/learn/CompleteButton";
import { LessonPlayer } from "@/components/learn/LessonPlayer";
import { QuizRunner } from "@/components/learn/QuizRunner";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { completeLessonAction, savePositionAction, submitQuizAction } from "@/server/learning/actions";
import { learnErrors } from "@/server/learning/error-key";
import { getLearnCourse, getLessonView } from "@/server/learning/queries";

export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ slug: string; lessonId: string }> }) {
  const user = await requireUser();
  const { slug: rawSlug, lessonId } = await params;
  const slug = safeDecodeSlug(rawSlug);
  if (slug === null) notFound();
  const course = await getLearnCourse(user, slug);
  if (!course) notFound();

  // The lesson must belong to this course (the layout only proved access to the course).
  const flat = course.modules.flatMap((m) => m.lessons);
  const index = flat.findIndex((l) => l.id === lessonId);
  if (index === -1) notFound();
  const lesson = await getLessonView(user.id, lessonId);
  if (!lesson) notFound();

  const lang = await getLang();
  const t = getT(lang);
  const errors = learnErrors(t);
  const base = `/learn/${encodeURIComponent(course.slug)}`;
  const prev = flat[index - 1];
  const next = flat[index + 1];
  const canComplete = !lesson.completed && lesson.quiz === null;

  return (
    <main className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-slate-600">
          {formatNumber(index + 1, lang)} / {formatNumber(flat.length, lang)}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{lesson.title}</h1>
          {lesson.completed ? (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">✓ {t("learn.completed")}</span>
          ) : null}
        </div>
      </header>

      {lesson.video?.status === "READY" ? (
        <LessonPlayer
          src={`/api/stream/${encodeURIComponent(lesson.video.id)}/index.m3u8`}
          startAt={lesson.completed ? 0 : lesson.positionSec}
          watermark={user.email}
          savePosition={savePositionAction.bind(null, lessonId)}
          onEnded={lesson.quiz === null ? completeLessonAction.bind(null, lessonId) : savePositionAction.bind(null, lessonId, 0)}
          labels={{ fullscreen: t("learn.fullscreen"), error: t("learn.videoError") }}
        />
      ) : (
        <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-slate-600">
          {lesson.video?.status === "PROCESSING" || lesson.video?.status === "UPLOADING" ? t("learn.videoPreparing") : t("learn.noVideo")}
        </div>
      )}

      {lesson.description ? <p className="whitespace-pre-wrap break-words text-slate-800">{lesson.description}</p> : null}

      {lesson.quiz ? (
        <QuizRunner
          questions={lesson.quiz.questions}
          passed={lesson.quiz.passed}
          action={submitQuizAction.bind(null, lessonId)}
          errors={errors}
          labels={{
            title: t("learn.quiz.title"),
            passMark: `${t("learn.quiz.passMark")}: ${formatNumber(lesson.quiz.passPercent, lang)}%`,
            submit: t("learn.quiz.submit"),
            pending: t("learn.working"),
            retry: t("learn.quiz.retry"),
            scoreLabel: t("learn.quiz.score"),
            passed: t("learn.quiz.passed"),
            notPassed: t("learn.quiz.notPassed"),
            right: t("learn.quiz.right"),
            wrong: t("learn.quiz.wrong"),
            unanswered: t("learn.quiz.unanswered"),
            alreadyPassed: t("learn.quiz.alreadyPassed"),
          }}
        />
      ) : null}

      {canComplete ? (
        <LearnActionButton
          action={completeLessonAction.bind(null, lessonId)}
          label={t("learn.markComplete")}
          pendingLabel={t("learn.working")}
          errors={errors}
        />
      ) : null}

      <nav aria-label={t("learn.lessonNav")} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        {prev ? (
          <Link href={`${base}/${encodeURIComponent(prev.id)}`} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50">
            ← {t("learn.prev")}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`${base}/${encodeURIComponent(next.id)}`} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            {t("learn.next")} →
          </Link>
        ) : null}
      </nav>
    </main>
  );
}
