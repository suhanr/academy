import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Icon } from "@/components/ui/Icon";
import { db } from "@/lib/db";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { cancelLiveSessionAction, createLiveSessionAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listLiveSessionsForCourse } from "@/server/learning/live";

export default async function CourseLivePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const course = await db.course.findUnique({ where: { id }, select: { title: true } });
  if (!course) notFound();
  const sessions = await listLiveSessionsForCourse(id);

  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);

  return (
    <main className="space-y-8">
      <header>
        <Link href={`/admin/courses/${encodeURIComponent(id)}`} className="inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-brand-600 hover:text-brand-700">
          <Icon name="arrowLeft" className="h-4 w-4" />
          {course.title}
        </Link>
        <h1 className="jost text-[32px] normal-case tb:text-[40px]">{t("admin.live.title")}</h1>
      </header>

      <section aria-labelledby="live-list" className="space-y-4">
        <h2 id="live-list" className="jost text-[25px] normal-case">
          {t("admin.live.listTitle")}
        </h2>
        {sessions.length === 0 ? <p className="text-slate-700">{t("admin.live.empty")}</p> : null}
        <ul className="space-y-3">
          {sessions.map((s) => (
            <li key={s.id} className="space-y-2 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[18px] font-medium">{s.title}</h3>
                {s.status === "CANCELLED" ? (
                  <span className="bg-rose-50 px-2.5 py-1 text-[15px] font-medium text-rose-700">{t("admin.live.cancelled")}</span>
                ) : null}
              </div>
              <p className="text-[15px] text-slate-700">
                {formatDateTime(s.startsAt, lang)} · {formatNumber(s.durationMin, lang)} {t("admin.lessons.minutes")} ·{" "}
                {formatNumber(s.booked, lang)}/{formatNumber(s.capacity, lang)} {t("admin.live.seats")}
              </p>
              {s.attendees.length > 0 ? (
                <details className="text-[15px]">
                  <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-600">{t("admin.live.attendees")}</summary>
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

      <section aria-labelledby="live-new" className="max-w-2xl space-y-4 bg-white p-5 tb:p-7">
        <h2 id="live-new" className="jost text-[25px] normal-case">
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
