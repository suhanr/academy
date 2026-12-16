import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { LearnActionButton } from "@/components/learn/CompleteButton";
import { LessonPlayer } from "@/components/learn/LessonPlayer";
import { StudyTimer } from "@/components/learn/StudyTimer";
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
      <StudyTimer lessonId={lessonId} />
      <header className="space-y-2">
        <p className="flex items-center gap-1.5 text-sm text-slate-600">
          <Link href={`/courses/${encodeURIComponent(course.slug)}`} className="hover:text-brand-700 hover:underline">
            {course.title}
          </Link>
          <Icon name="chevronRight" className="h-3.5 w-3.5" />
          <span>
            {t("learn.lessonOf")} {formatNumber(index + 1, lang)} / {formatNumber(flat.length, lang)}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{lesson.title}</h1>
          {lesson.completed ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
              <Icon name="check" className="h-3.5 w-3.5" />
              {t("learn.completed")}
            </span>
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
        lesson.video || !lesson.description ? (
          <div className="flex aspect-video items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-600">
            {lesson.video?.status === "PROCESSING" || lesson.video?.status === "UPLOADING" ? t("learn.videoPreparing") : t("learn.noVideo")}
          </div>
        ) : null
      )}

      {lesson.description ? (
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-800">{lesson.description}</p>
        </article>
      ) : null}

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

      {course.progress.total > 0 && course.progress.percent === 100 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="flex items-center gap-2 font-semibold text-emerald-900">
            <Icon name="award" className="h-5 w-5" />
            {t("learn.courseDone")}
          </p>
          <Link
            href={`/certificate/${encodeURIComponent(course.slug)}`}
            className="inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700"
          >
            {t("learn.certificate")}
          </Link>
        </div>
      ) : null}

      <nav aria-label={t("learn.lessonNav")} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
        {prev ? (
          <Link href={`${base}/${encodeURIComponent(prev.id)}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold hover:bg-slate-50">
            <Icon name="arrowLeft" className="h-4 w-4" />
            {t("learn.prev")}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`${base}/${encodeURIComponent(next.id)}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white shadow-md shadow-brand-600/25 hover:bg-brand-700">
            {t("learn.next")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        ) : null}
      </nav>
    </main>
  );
}
