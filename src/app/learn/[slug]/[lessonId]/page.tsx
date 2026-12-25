import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Icon } from "@/components/ui/Icon";
import { LearnActionButton } from "@/components/learn/CompleteButton";
import { LessonPlayer } from "@/components/learn/LessonPlayer";
import { playerLabels } from "@/components/learn/player/labels";
import { StudyTimer } from "@/components/learn/StudyTimer";
import { QuizRunner } from "@/components/learn/QuizRunner";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { completeLessonAction, savePositionAction, startQuizAction, submitQuizAction } from "@/server/learning/actions";
import { learnErrors } from "@/server/learning/error-key";
import { getLearnCourse, getLessonView } from "@/server/learning/queries";
import { addNoteAction, deleteNoteAction, reportLessonAction } from "@/server/study/actions";
import { listLessonNotes, NOTE_LIMITS } from "@/server/study/notes";
import { REPORT_LIMITS } from "@/server/study/reports";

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
  const [lesson, notes] = await Promise.all([getLessonView(user.id, lessonId), listLessonNotes(user.id, lessonId)]);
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
          videoId={lesson.video.id}
          lessonId={lessonId}
          title={lesson.title}
          lang={lang}
          durationSec={flat[index]!.durationSec}
          startAt={lesson.completed ? 0 : lesson.positionSec}
          watermark={`${user.name}, ${user.email}`}
          savePosition={savePositionAction.bind(null, lessonId)}
          onEnded={lesson.quiz === null ? completeLessonAction.bind(null, lessonId) : savePositionAction.bind(null, lessonId, 0)}
          labels={playerLabels(t)}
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
          timed={lesson.quiz.timeLimitMin !== null ? { start: startQuizAction.bind(null, lessonId) } : undefined}
          errors={errors}
          labels={{
            timedIntro: t("learn.quiz.timedIntro")
              .replace("{min}", formatNumber(lesson.quiz.timeLimitMin ?? 0, lang))
              .replace("{neg}", lesson.quiz.negativePercent > 0 ? t("learn.quiz.negative").replace("{pct}", formatNumber(lesson.quiz.negativePercent, lang)) : t("learn.quiz.noNegative")),
            start: t("learn.quiz.start"),
            timeLeft: t("learn.quiz.timeLeft"),
            timeUp: t("learn.quiz.timeUp"),
            submitAnyway: t("learn.quiz.submitAnyway"),
            tally: t("learn.quiz.tally"),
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

      <section aria-labelledby="notes-title" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <h2 id="notes-title" className="text-lg font-bold">
          {t("notes.title")}
        </h2>
        <AdminForm
          action={addNoteAction.bind(null, lessonId)}
          submitLabel={t("notes.add")}
          pendingLabel={t("learn.working")}
          errors={errors}
          resetOnSuccess
        >
          <AdminField id="note-body" name="body" label={t("notes.label")} kind="textarea" rows={3} required maxLength={NOTE_LIMITS.maxLength} />
        </AdminForm>
        {notes.length === 0 ? (
          <p className="text-sm text-slate-600">{t("notes.empty")}</p>
        ) : (
          <ul className="space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3">
                <div className="min-w-0">
                  <p className="whitespace-pre-wrap break-words">{n.body}</p>
                  <p className="mt-1 text-xs text-slate-500">{formatDateTime(n.createdAt, lang)}</p>
                </div>
                <ActionButton action={deleteNoteAction.bind(null, n.id)} label={t("notes.delete")} pendingLabel={t("learn.working")} errors={errors} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="rounded-2xl border border-slate-200 bg-white shadow-card">
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-6 py-3 text-sm font-semibold text-slate-700 hover:text-brand-700">
          <Icon name="help" className="h-4 w-4" />
          {t("report.summary")}
        </summary>
        <div className="space-y-3 border-t border-slate-100 p-6">
          <p className="text-sm text-slate-700">{t("report.intro")}</p>
          <AdminForm
            action={reportLessonAction.bind(null, lessonId)}
            submitLabel={t("report.submit")}
            pendingLabel={t("learn.working")}
            successMessage={t("report.sent")}
            errors={errors}
            resetOnSuccess
          >
            <AdminField id="report-message" name="message" label={t("report.label")} kind="textarea" rows={4} required maxLength={REPORT_LIMITS.maxLength} />
          </AdminForm>
        </div>
      </details>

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
