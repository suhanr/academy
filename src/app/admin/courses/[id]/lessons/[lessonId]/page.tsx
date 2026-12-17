import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { VideoUploader } from "@/components/admin/VideoUploader";
import { formatDuration } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import {
  deleteLessonAction,
  deleteQuizAction,
  deleteVideoAction,
  retryVideoAction,
  saveQuizAction,
  setLessonPreviewAction,
  updateLessonAction,
} from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getQuizForEdit } from "@/server/learning/quiz";
import { formatQuizText } from "@/server/learning/quiz-text";
import { getLessonForAdmin } from "@/server/learning/queries";

export default async function LessonContentPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  await requireAdminPage();
  const { id, lessonId } = await params;
  const lesson = await getLessonForAdmin(id, lessonId);
  if (!lesson) notFound();
  const quiz = await getQuizForEdit(lessonId);

  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const video = lesson.video;
  const card = "space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm";

  return (
    <main className="space-y-8">
      <header className="space-y-2">
        <Link href={`/admin/courses/${encodeURIComponent(id)}`} className="text-sm text-brand-700 underline">
          {t("admin.lesson.back")}
        </Link>
        <h1 className="text-2xl font-bold">{lesson.title}</h1>
      </header>

      <section aria-labelledby="details-heading" className={`${card} max-w-2xl`}>
        <h2 id="details-heading" className="text-xl font-semibold">
          {t("admin.lesson.detailsTitle")}
        </h2>
        <AdminForm
          action={updateLessonAction.bind(null, lessonId)}
          submitLabel={t("admin.lesson.save")}
          pendingLabel={t("admin.working")}
          errors={errors}
          successMessage={t("admin.saved")}
        >
          <AdminField id="lesson-title" name="title" label={t("admin.lessons.fieldTitle")} required maxLength={200} defaultValue={lesson.title} />
          <AdminField id="lesson-description" name="description" label={t("admin.field.description")} kind="textarea" maxLength={20000} defaultValue={lesson.description} />
          <AdminField
            id="lesson-minutes"
            name="durationMinutes"
            label={t("admin.field.durationMinutes")}
            kind="number"
            maxLength={4}
            defaultValue={lesson.durationSec ? Math.max(1, Math.round(lesson.durationSec / 60)) : null}
          />
        </AdminForm>
      </section>

      <section aria-labelledby="preview-heading" className={`${card} max-w-2xl`}>
        <h2 id="preview-heading" className="text-xl font-semibold">
          {t("admin.preview.title")}
        </h2>
        <p className="text-sm text-slate-700">{t("admin.preview.intro")}</p>
        <p role="status" className={`rounded-lg p-3 text-sm ${lesson.isFreePreview ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-700"}`}>
          {lesson.isFreePreview ? t("admin.preview.on") : t("admin.preview.off")}
        </p>
        <ActionButton
          key={String(lesson.isFreePreview)}
          action={setLessonPreviewAction.bind(null, lessonId, !lesson.isFreePreview)}
          label={lesson.isFreePreview ? t("admin.preview.turnOff") : t("admin.preview.turnOn")}
          pendingLabel={t("admin.working")}
          variant={lesson.isFreePreview ? "default" : "primary"}
          errors={errors}
        />
      </section>

      <section aria-labelledby="video-heading" className={`${card} max-w-2xl`}>
        <h2 id="video-heading" className="text-xl font-semibold">
          {t("admin.video.title")}
        </h2>
        {video === null ? <p className="text-slate-700">{t("admin.video.none")}</p> : null}
        {video?.status === "PROCESSING" ? (
          <>
            <AutoRefresh />
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {t("admin.video.processing")}
            </p>
          </>
        ) : null}
        {video?.status === "UPLOADING" ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t("admin.video.interrupted")}</p>
        ) : null}
        {video?.status === "READY" ? (
          <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
            {t("admin.video.ready")}
            {video.durationSec ? ` — ${t("admin.video.length")}: ${formatDuration(video.durationSec, lang)}` : ""}
            <span className="block text-xs text-emerald-700">{video.originalName}</span>
          </p>
        ) : null}
        {video?.status === "FAILED" ? (
          <div className="space-y-3">
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              {t("admin.video.failed")}
              {video.error ? <span className="mt-1 block break-words text-xs">{video.error}</span> : null}
            </p>
            <ActionButton
              action={retryVideoAction.bind(null, lessonId)}
              label={t("admin.video.retry")}
              pendingLabel={t("admin.working")}
              errors={errors}
            />
          </div>
        ) : null}

        <div className="border-t border-slate-200 pt-4">
          <VideoUploader
            lessonId={lessonId}
            labels={{
              choose: video ? t("admin.video.replace") : t("admin.video.choose"),
              upload: t("admin.video.upload"),
              uploading: t("admin.video.uploadingPct"),
              finishing: t("admin.video.finishing"),
              failed: t("admin.video.uploadFailed"),
              tooLarge: t("admin.video.tooLarge"),
              hint: t("admin.video.hint"),
            }}
          />
        </div>
        {video ? (
          <ActionButton
            action={deleteVideoAction.bind(null, lessonId)}
            label={t("admin.video.delete")}
            pendingLabel={t("admin.working")}
            variant="danger"
            confirmText={t("admin.video.confirmDelete")}
            confirmLabel={t("admin.course.deleteConfirm")}
            cancelLabel={t("common.cancel")}
            errors={errors}
          />
        ) : null}
      </section>

      <section aria-labelledby="quiz-heading" className={`${card} max-w-2xl`}>
        <h2 id="quiz-heading" className="text-xl font-semibold">
          {t("admin.quiz.title")}
        </h2>
        <p className="text-sm text-slate-700">{t("admin.quiz.intro")}</p>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-800">{t("admin.quiz.example")}</pre>
        <AdminForm
          action={saveQuizAction.bind(null, lessonId)}
          submitLabel={t("admin.quiz.save")}
          pendingLabel={t("admin.working")}
          errors={errors}
          successMessage={t("admin.saved")}
        >
          <AdminField id="passPercent" name="passPercent" label={t("admin.quiz.fieldPass")} kind="number" required maxLength={3} defaultValue={quiz?.passPercent ?? 60} />
          <AdminField id="timeLimitMin" name="timeLimitMin" label={t("admin.quiz.fieldTime")} hint={t("admin.quiz.hintTime")} kind="number" maxLength={3} defaultValue={quiz?.timeLimitMin ?? null} />
          <AdminField id="negativePercent" name="negativePercent" label={t("admin.quiz.fieldNegative")} hint={t("admin.quiz.hintNegative")} kind="number" maxLength={3} defaultValue={quiz?.negativePercent ?? 0} />
          <AdminField
            id="questions"
            name="questions"
            label={t("admin.quiz.fieldQuestions")}
            kind="textarea"
            rows={14}
            required
            maxLength={60000}
            defaultValue={quiz ? formatQuizText(quiz.questions) : ""}
          />
        </AdminForm>
        {quiz ? (
          <ActionButton
            action={deleteQuizAction.bind(null, lessonId)}
            label={t("admin.quiz.delete")}
            pendingLabel={t("admin.working")}
            variant="danger"
            confirmText={t("admin.quiz.confirmDelete")}
            confirmLabel={t("admin.course.deleteConfirm")}
            cancelLabel={t("common.cancel")}
            errors={errors}
          />
        ) : null}
      </section>
      <section aria-labelledby="lesson-delete" className="max-w-2xl space-y-3 rounded-xl border border-red-200 bg-white p-5">
        <h2 id="lesson-delete" className="text-xl font-semibold text-red-800">
          {t("admin.lesson.delete")}
        </h2>
        <ActionButton
          action={deleteLessonAction.bind(null, lessonId)}
          label={t("admin.lesson.delete")}
          pendingLabel={t("admin.working")}
          variant="danger"
          confirmText={t("admin.lesson.confirmDelete")}
          confirmLabel={t("admin.course.deleteConfirm")}
          cancelLabel={t("common.cancel")}
          errors={errors}
          redirectTo={`/admin/courses/${id}`}
        />
      </section>
    </main>
  );
}
