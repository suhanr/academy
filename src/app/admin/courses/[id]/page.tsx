import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { ReorderButtons } from "@/components/admin/ReorderButtons";
import { CATEGORIES, COVER_THEMES, LEVELS } from "@/lib/catalog-meta";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import {
  addLessonAction,
  addModuleAction,
  deleteCourseAction,
  deleteModuleAction,
  publishCourseAction,
  reorderLessonsAction,
  reorderModulesAction,
  renameModuleAction,
  unpublishCourseAction,
  updateCourseAction,
} from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getCourseForEdit } from "@/server/admin/queries";

export default async function EditCoursePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const course = await getCourseForEdit(id);
  if (!course) notFound();

  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const published = course.status === "PUBLISHED";
  const moduleIds = course.modules.map((m) => m.id);

  return (
    <main className="space-y-10">
      <header className="space-y-3">
        <Link href="/admin/courses" className="text-sm underline">
          {t("common.back")}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{course.title}</h1>
          <p className="text-sm">
            <span className="text-slate-600">{t("admin.course.statusLabel")}: </span>
            <strong>{published ? t("course.status.published") : t("course.status.draft")}</strong>
          </p>
        </div>
        <Link href={`/admin/courses/${encodeURIComponent(course.id)}/live`} className="inline-block text-sm font-medium text-indigo-700 underline">
          {t("admin.live.link")}
        </Link>
        <ActionButton
          // Remount per status so the confirmation state never carries over to the other action.
          key={course.status}
          action={(published ? unpublishCourseAction : publishCourseAction).bind(null, course.id)}
          label={published ? t("admin.course.unpublish") : t("admin.course.publish")}
          pendingLabel={t("admin.working")}
          variant={published ? "default" : "primary"}
          confirmText={published ? t("admin.course.confirmUnpublish") : t("admin.course.confirmPublish")}
          confirmLabel={t("admin.orders.confirmYes")}
          cancelLabel={t("common.cancel")}
          errors={errors}
        />
      </header>

      <section aria-labelledby="details-heading" className="max-w-2xl space-y-4">
        <h2 id="details-heading" className="text-xl font-semibold">
          {t("admin.course.detailsTitle")}
        </h2>
        <AdminForm
          action={updateCourseAction.bind(null, course.id)}
          submitLabel={t("admin.course.saveSubmit")}
          pendingLabel={t("admin.working")}
          errors={errors}
          successMessage={t("admin.saved")}
        >
          <AdminField id="title" name="title" label={t("admin.field.title")} required maxLength={200} defaultValue={course.title} />
          <AdminField id="summary" name="summary" label={t("admin.field.summary")} kind="textarea" required maxLength={500} defaultValue={course.summary} />
          <AdminField id="description" name="description" label={t("admin.field.description")} kind="textarea" required maxLength={20000} defaultValue={course.description} />
          <AdminField id="priceBdt" name="priceBdt" label={t("admin.field.priceBdt")} kind="number" required maxLength={8} defaultValue={course.priceBdt} hint={t("admin.field.priceHint")} />
          <AdminField id="thumbnailUrl" name="thumbnailUrl" label={t("admin.field.thumbnailUrl")} kind="url" maxLength={2048} defaultValue={course.thumbnailUrl} hint={t("admin.field.thumbnailHint")} />
          <AdminField
            id="category"
            name="category"
            label={t("admin.field.category")}
            kind="select"
            defaultValue={course.category}
            options={[{ value: "", label: t("admin.field.categoryNone") }, ...CATEGORIES.map((c) => ({ value: c, label: t(`category.${c}`) }))]}
          />
          <AdminField
            id="level"
            name="level"
            label={t("admin.field.level")}
            kind="select"
            defaultValue={course.level}
            options={LEVELS.map((l) => ({ value: l, label: t(`level.${l}`) }))}
          />
          <AdminField id="instructorName" name="instructorName" label={t("admin.field.instructorName")} maxLength={100} defaultValue={course.instructorName} />
          <AdminField id="instructorTitle" name="instructorTitle" label={t("admin.field.instructorTitle")} maxLength={150} defaultValue={course.instructorTitle} />
          <AdminField id="instructorBio" name="instructorBio" label={t("admin.field.instructorBio")} kind="textarea" rows={3} maxLength={1500} defaultValue={course.instructorBio} />
          <AdminField id="outcomes" name="outcomes" label={t("admin.field.outcomes")} kind="textarea" rows={5} maxLength={3000} defaultValue={course.outcomes} />
          <AdminField id="requirements" name="requirements" label={t("admin.field.requirements")} kind="textarea" rows={3} maxLength={2000} defaultValue={course.requirements} />
          <AdminField
            id="coverTheme"
            name="coverTheme"
            label={t("admin.field.coverTheme")}
            kind="select"
            defaultValue={course.coverTheme}
            options={Array.from({ length: COVER_THEMES }, (_, i) => ({ value: String(i), label: `${t("admin.field.coverOption")} ${formatNumber(i + 1, lang)}` }))}
          />
        </AdminForm>
      </section>

      <section aria-labelledby="modules-heading" className="space-y-6">
        <h2 id="modules-heading" className="text-xl font-semibold">
          {t("admin.modules.title")}
        </h2>
        {course.modules.length === 0 ? <p className="text-slate-700">{t("admin.modules.empty")}</p> : null}
        <ol className="space-y-6">
          {course.modules.map((mod, mi) => {
            const lessonIds = mod.lessons.map((l) => l.id);
            return (
              <li key={mod.id} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">
                    {formatNumber(mi + 1, lang)}. {mod.title}
                  </h3>
                  <ReorderButtons
                    ids={moduleIds}
                    index={mi}
                    action={reorderModulesAction.bind(null, course.id)}
                    itemName={mod.title}
                    upLabel={t("admin.move.up")}
                    downLabel={t("admin.move.down")}
                    errors={errors}
                  />
                </div>
                {mod.lessons.length === 0 ? (
                  <p className="text-sm text-slate-700">{t("admin.lessons.empty")}</p>
                ) : (
                  <ol className="space-y-2">
                    {mod.lessons.map((lesson, li) => (
                      <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 px-3 py-2">
                        <span>
                          {formatNumber(li + 1, lang)}. {lesson.title}
                          {lesson.durationSec ? (
                            <span className="ml-2 text-sm text-slate-600">
                              {formatNumber(Math.max(1, Math.round(lesson.durationSec / 60)), lang)} {t("admin.lessons.minutes")}
                            </span>
                          ) : null}
                        </span>
                        <Link
                          href={`/admin/courses/${encodeURIComponent(course.id)}/lessons/${encodeURIComponent(lesson.id)}`}
                          className="text-sm font-medium text-indigo-700 underline"
                        >
                          {t("admin.lessons.manage")}
                          {lesson.hasVideo ? ` · ${t("admin.lessons.hasVideo")}` : ""}
                          {lesson.hasQuiz ? ` · ${t("admin.lessons.hasQuiz")}` : ""}
                        </Link>
                        <ReorderButtons
                          ids={lessonIds}
                          index={li}
                          action={reorderLessonsAction.bind(null, mod.id)}
                          itemName={lesson.title}
                          upLabel={t("admin.move.up")}
                          downLabel={t("admin.move.down")}
                          errors={errors}
                        />
                      </li>
                    ))}
                  </ol>
                )}
                <details className="rounded-lg border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-medium">{t("admin.module.edit")}</summary>
                  <div className="mt-3 space-y-4">
                    <AdminForm
                      action={renameModuleAction.bind(null, mod.id)}
                      submitLabel={t("admin.module.renameSubmit")}
                      pendingLabel={t("admin.working")}
                      errors={errors}
                      successMessage={t("admin.saved")}
                    >
                      <AdminField id={`module-rename-${mod.id}`} name="title" label={t("admin.modules.fieldTitle")} required maxLength={200} defaultValue={mod.title} />
                    </AdminForm>
                    <ActionButton
                      action={deleteModuleAction.bind(null, mod.id)}
                      label={t("admin.module.delete")}
                      pendingLabel={t("admin.working")}
                      variant="danger"
                      confirmText={t("admin.module.confirmDelete")}
                      confirmLabel={t("admin.course.deleteConfirm")}
                      cancelLabel={t("common.cancel")}
                      errors={errors}
                    />
                  </div>
                </details>
                <details className="rounded-lg border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    {t("admin.lessons.addTitle")}: {mod.title}
                  </summary>
                  <div className="mt-3">
                    <AdminForm
                      action={addLessonAction.bind(null, mod.id)}
                      submitLabel={t("admin.lessons.addSubmit")}
                      pendingLabel={t("admin.working")}
                      errors={errors}
                      resetOnSuccess
                    >
                      <AdminField id={`lesson-title-${mod.id}`} name="title" label={t("admin.lessons.fieldTitle")} required maxLength={200} />
                      <AdminField id={`lesson-desc-${mod.id}`} name="description" label={t("admin.field.description")} kind="textarea" maxLength={20000} />
                      <AdminField id={`lesson-min-${mod.id}`} name="durationMinutes" label={t("admin.field.durationMinutes")} kind="number" maxLength={4} />
                    </AdminForm>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>

        <div className="max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="font-semibold">{t("admin.modules.addTitle")}</h3>
          <AdminForm
            action={addModuleAction.bind(null, course.id)}
            submitLabel={t("admin.modules.addSubmit")}
            pendingLabel={t("admin.working")}
            errors={errors}
            resetOnSuccess
          >
            <AdminField id="module-title" name="title" label={t("admin.modules.fieldTitle")} required maxLength={200} />
          </AdminForm>
        </div>
      </section>

      <section aria-labelledby="delete-heading" className="max-w-2xl space-y-3 rounded-lg border border-red-200 p-4">
        <h2 id="delete-heading" className="text-xl font-semibold text-red-800">
          {t("admin.course.deleteTitle")}
        </h2>
        <p className="text-sm text-slate-700">{t("admin.course.deleteWarning")}</p>
        <ActionButton
          action={deleteCourseAction.bind(null, course.id)}
          label={t("admin.course.deleteAsk")}
          pendingLabel={t("admin.working")}
          variant="danger"
          confirmText={t("admin.course.deleteConfirmText")}
          confirmLabel={t("admin.course.deleteConfirm")}
          cancelLabel={t("common.cancel")}
          errors={errors}
          redirectTo="/admin/courses"
        />
      </section>
    </main>
  );
}
