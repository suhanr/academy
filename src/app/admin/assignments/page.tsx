import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Panel } from "@/components/portal/Shell";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { createAssignmentAction, deleteAssignmentAction, gradeSubmissionAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { listAssignmentsForAdmin, listSubmissions } from "@/server/portal/assignments";

export default async function AdminAssignmentsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const [queue, graded, assignments, courses] = await Promise.all([listSubmissions("SUBMITTED"), listSubmissions("GRADED", 10), listAssignmentsForAdmin(), listCourseOptions()]);
  const errors = adminErrors(t);
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-5">
      <h1 className="text-3xl">{t("admin.asg.title")}</h1>

      <Panel title={`${t("admin.asg.queue")} (${n(queue.length)})`}>
        {queue.length === 0 ? <p className="text-slate-600">{t("admin.asg.queueEmpty")}</p> : null}
        <ul className="space-y-4">
          {queue.map((s) => (
            <li key={s.id} className="rounded-sm border border-slate-200 p-4">
              <p className="text-xs text-slate-500">
                {s.assignment.courseTitle} · {formatDateTime(s.submittedAt, lang)}
              </p>
              <p className="mt-1 font-semibold">
                {s.assignment.title} <span className="font-normal text-slate-600">· {s.student.name} ({s.student.email})</span>
              </p>
              <p className="mt-3 max-h-64 overflow-y-auto whitespace-pre-line break-words rounded-sm bg-slate-50 p-3 text-sm">{s.body}</p>
              <AdminForm action={gradeSubmissionAction.bind(null, s.id)} submitLabel={t("admin.asg.grade")} pendingLabel={t("admin.asg.grading")} successMessage={t("admin.asg.graded")} errors={errors} className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr] sm:items-start">
                <AdminField id={`score-${s.id}`} name="score" label={`${t("admin.asg.score")} (০-${n(s.assignment.maxScore)})`} kind="number" required />
                <AdminField id={`fb-${s.id}`} name="feedback" label={t("admin.asg.feedback")} kind="textarea" rows={2} maxLength={5000} />
              </AdminForm>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("admin.asg.new")}>
          {courses.length === 0 ? (
            <p className="text-slate-600">{t("admin.asg.noCourse")}</p>
          ) : (
            <AdminForm action={createAssignmentAction} submitLabel={t("admin.asg.create")} pendingLabel={t("admin.asg.creating")} successMessage={t("admin.asg.created")} errors={errors} resetOnSuccess>
              <AdminField id="a-course" name="courseId" label={t("admin.asg.fCourse")} kind="select" defaultValue={courses[0].id} options={courses.map((c) => ({ value: c.id, label: c.title }))} />
              <AdminField id="a-title" name="title" label={t("admin.asg.fTitle")} required maxLength={200} />
              <AdminField id="a-ins" name="instructions" label={t("admin.asg.fInstructions")} kind="textarea" rows={5} maxLength={10000} />
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminField id="a-max" name="maxScore" label={t("admin.asg.fMax")} kind="number" defaultValue={100} />
                <AdminField id="a-due" name="dueAt" label={t("admin.asg.fDue")} kind="datetime" />
              </div>
            </AdminForm>
          )}
        </Panel>
        <Panel title={t("admin.asg.list")}>
          {assignments.length === 0 ? <p className="text-slate-600">{t("admin.asg.empty")}</p> : null}
          <ul className="divide-y divide-slate-100">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-xs text-slate-500">
                    {a.courseTitle} · {t("admin.asg.submitted")}: {n(a.submitted)} · {t("admin.asg.pending")}: {n(a.pending)}
                    {a.dueAt ? ` · ${formatDateTime(a.dueAt, lang)}` : ""}
                  </p>
                </div>
                <ActionButton
                  action={deleteAssignmentAction.bind(null, a.id)}
                  label={t("admin.delete")}
                  pendingLabel={t("admin.deleting")}
                  errors={errors}
                  variant="danger"
                  confirmText={t("admin.confirmDelete")}
                  confirmLabel={t("admin.confirm")}
                  cancelLabel={t("admin.cancel")}
                  ariaLabel={`${t("admin.delete")}: ${a.title}`}
                />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {graded.length > 0 ? (
        <Panel title={t("admin.asg.recent")}>
          <ul className="divide-y divide-slate-100 text-sm">
            {graded.map((g) => (
              <li key={g.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span>
                  <span className="font-semibold">{g.student.name}</span> · {g.assignment.title}
                </span>
                <span className="tabular-nums text-emerald-700">
                  {n(g.score ?? 0)} / {n(g.assignment.maxScore)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </main>
  );
}
