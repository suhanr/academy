import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { cancelLiveSessionAction, createLiveSessionAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getCourseForEdit } from "@/server/admin/queries";
import { listLiveSessionsForCourse } from "@/server/learning/live";

export default async function CourseLivePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const course = await getCourseForEdit(id);
  if (!course) notFound();
  const sessions = await listLiveSessionsForCourse(id);

  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);

  return (
    <main className="space-y-8">
      <header className="space-y-2">
        <Link href={`/admin/courses/${encodeURIComponent(id)}`} className="text-sm text-indigo-700 underline">
          {t("admin.lesson.back")}
        </Link>
        <h1 className="text-2xl font-bold">
          {t("admin.live.title")}: {course.title}
        </h1>
      </header>

      <section aria-labelledby="live-list" className="space-y-4">
        <h2 id="live-list" className="text-xl font-semibold">
          {t("admin.live.listTitle")}
        </h2>
        {sessions.length === 0 ? <p className="text-slate-700">{t("admin.live.empty")}</p> : null}
        <ul className="space-y-3">
          {sessions.map((s) => (
            <li key={s.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{s.title}</h3>
                {s.status === "CANCELLED" ? (
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">{t("admin.live.cancelled")}</span>
                ) : null}
              </div>
              <p className="text-sm text-slate-700">
                {formatDateTime(s.startsAt, lang)} · {formatNumber(s.durationMin, lang)} {t("admin.lessons.minutes")} ·{" "}
                {formatNumber(s.booked, lang)}/{formatNumber(s.capacity, lang)} {t("admin.live.seats")}
              </p>
              {s.attendees.length > 0 ? (
                <details className="text-sm">
                  <summary className="cursor-pointer font-medium">{t("admin.live.attendees")}</summary>
                  <ul className="mt-2 list-disc pl-5 text-slate-700">
                    {s.attendees.map((a) => (
                      <li key={a.email}>
                        {a.name} ({a.email})
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {s.status === "SCHEDULED" ? (
                <ActionButton
                  action={cancelLiveSessionAction.bind(null, s.id)}
                  label={t("admin.live.cancel")}
                  pendingLabel={t("admin.working")}
                  variant="danger"
                  confirmText={t("admin.live.confirmCancel")}
                  confirmLabel={t("admin.orders.confirmYes")}
                  cancelLabel={t("common.cancel")}
                  errors={errors}
                />
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="live-new" className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 id="live-new" className="text-xl font-semibold">
          {t("admin.live.createTitle")}
        </h2>
        <AdminForm
          action={createLiveSessionAction.bind(null, id)}
          submitLabel={t("admin.live.create")}
          pendingLabel={t("admin.working")}
          errors={errors}
          resetOnSuccess
          successMessage={t("admin.saved")}
        >
          <AdminField id="live-title" name="title" label={t("admin.field.title")} required maxLength={200} />
          <AdminField id="live-desc" name="description" label={t("admin.field.description")} kind="textarea" maxLength={2000} />
          <AdminField id="live-start" name="startsAt" label={t("admin.live.fieldStarts")} kind="datetime" required />
          <AdminField id="live-dur" name="durationMin" label={t("admin.live.fieldDuration")} kind="number" required maxLength={3} defaultValue={60} />
          <AdminField id="live-cap" name="capacity" label={t("admin.live.fieldCapacity")} kind="number" required maxLength={4} defaultValue={30} />
          <AdminField id="live-url" name="meetingUrl" label={t("admin.live.fieldUrl")} kind="url" required maxLength={2048} hint={t("admin.live.urlHint")} />
        </AdminForm>
      </section>
    </main>
  );
}
