import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { GradeForm } from "@/components/portal/GradeForm";
import { FORM, TOOLS } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { createAssignmentAction, deleteAssignmentAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { getLiveCourse } from "@/server/classes/course";
import { listSlots } from "@/server/classes/slots";
import { getSubmission, listAssignmentsForAdmin, listSubmissions } from "@/server/portal/assignments";
import { getSite } from "@/server/site/mode";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.asg.title") };
}

const PATH = "/admin/assignments";
const open = (id: string) => `${PATH}?s=${encodeURIComponent(id)}`;

export default async function AdminAssignmentsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const wanted = (await searchParams).s;
  const live = (await getSite()) === "live";
  const kind = live ? "LIVE" : "VIDEO";
  const course = live ? await getLiveCourse() : null;
  const slots = course ? await listSlots(course.id) : [];
  const [queue, graded, assignments, courses, asked] = await Promise.all([
    listSubmissions("SUBMITTED", 200, kind),
    listSubmissions("GRADED", 10, kind),
    listAssignmentsForAdmin(kind),
    listCourseOptions(kind),
    typeof wanted === "string" ? getSubmission(wanted) : null,
  ]);
  const errors = adminErrors(t);
  const n = (v: number) => formatNumber(v, lang);
  const current = asked ?? queue[0] ?? null;
  const place = queue.findIndex((s) => s.id === current?.id);
  // After the last one the queue starts again from the oldest.
  const next = queue.length > 1 && place >= 0 ? queue[(place + 1) % queue.length] : null;

  return (
    <main className="space-y-5">
      <PageHead title={t(live ? "class.nav.homework" : "admin.asg.title")} />

      {current ? (
        <section aria-labelledby="mark-title" className="bg-white p-5 tb:p-7">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="text-[16px] text-slate-700">
              {place >= 0 ? t("portal2.mark.place").replace("{a}", n(place + 1)).replace("{b}", n(queue.length)) : t("portal2.mark.already")}
            </p>
            {next || place < 0 ? (
              <Link href={next ? open(next.id) : PATH} className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
                {t(next ? "portal2.mark.next" : "portal2.mark.toQueue")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            ) : null}
          </div>
          <div className="mt-3 grid gap-6 border-t border-slate-200 pt-5 xl:grid-cols-[3fr_2fr] xl:gap-8">
            <div className="min-w-0">
              <h2 id="mark-title" className="text-[24px] leading-snug">{current.student.name}</h2>
              <p className="mt-0.5 break-words text-[15px] text-slate-600">
                {current.student.email}, {formatDateTime(current.submittedAt, lang)}
              </p>
              <p className="mt-4 text-[17px] font-medium leading-snug">{current.assignment.title}</p>
              <p className="text-[15px] text-slate-600">{current.assignment.courseTitle}</p>
              {current.assignment.instructions ? (
                <details className="mt-1">
                  <summary className="flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700">
                    {t("portal2.mark.task")}
                    <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
                  </summary>
                  <p className="whitespace-pre-line break-words border-l border-slate-300 pl-4 text-[16px] leading-relaxed text-slate-700">{current.assignment.instructions}</p>
                </details>
              ) : null}
              <p className="mt-3 whitespace-pre-line break-words border-l-4 border-brand-600 bg-paper p-4 text-[17px] leading-relaxed tb:p-5">{current.body}</p>
            </div>
            <GradeForm
              key={current.id}
              id={current.id}
              score={current.score}
              feedback={current.feedback}
              nextHref={next ? open(next.id) : PATH}
              labels={{
                score: `${t("admin.asg.score")} (${n(0)} - ${n(current.assignment.maxScore)})`,
                feedback: t("admin.asg.feedback"),
                save: t(current.status === "GRADED" ? "portal2.mark.change" : "admin.asg.grade"),
                saving: t("admin.asg.grading"),
                done: t("portal2.mark.saved").replace("{name}", current.student.name),
              }}
              errors={errors}
            />
          </div>
        </section>
      ) : (
        <section className="bg-white p-6 text-[17px] leading-relaxed tb:p-8">
          <h2 className="text-[20px] font-medium">{t("portal2.todo.clear")}</h2>
          <p className="mt-1 text-slate-700">{t("admin.asg.queueEmpty")}</p>
        </section>
      )}

      {graded.length > 0 ? (
        <Panel title={t("admin.asg.recent")}>
          <ul className="divide-y divide-slate-200 border-t border-slate-200">
            {graded.map((g) => (
              <li key={g.id}>
                <Link href={open(g.id)} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 py-2.5 text-[16px] transition-colors hover:text-brand-700">
                  <span className="min-w-0">
                    <span className="font-medium">{g.student.name}</span>
                    <span className="block text-[15px] text-slate-600">{g.assignment.title}</span>
                  </span>
                  <span className="font-medium">
                    {n(g.score ?? 0)}/{n(g.assignment.maxScore)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel id="new" title={t(live ? "class.adm.newTask" : "admin.asg.new")}>
          {courses.length === 0 ? (
            <p className="text-[16px] text-slate-700">{t(live ? "class.adm.courseFirst" : "admin.asg.noCourse")}</p>
          ) : (
            <AdminForm action={createAssignmentAction} submitLabel={t(live ? "class.adm.newTask" : "admin.asg.create")} pendingLabel={t("admin.asg.creating")} successMessage={t(live ? "class.adm.taskGiven" : "admin.asg.created")} errors={errors} resetOnSuccess className={FORM}>
              {course ? (
                <>
                  <input type="hidden" name="courseId" value={course.id} />
                  <AdminField id="a-slot" name="batchId" label={t("class.adm.forWhom")} kind="select" defaultValue="" options={[{ value: "", label: t("class.adm.allStudents") }, ...slots.map((s) => ({ value: s.id, label: s.name }))]} />
                  <AdminField
                    id="a-topic"
                    name="lessonId"
                    label={t("class.adm.ofClass")}
                    kind="select"
                    defaultValue=""
                    options={[{ value: "", label: t("class.adm.noClass") }, ...course.modules.flatMap((m) => m.topics).map((x) => ({ value: x.id, label: `${fill(t("class.number"), { n: n(x.number) })}: ${x.title}` }))]}
                  />
                </>
              ) : null}
              {course ? null : <AdminField id="a-course" name="courseId" label={t("admin.asg.fCourse")} kind="select" defaultValue={courses[0].id} options={courses.map((c) => ({ value: c.id, label: c.title }))} />}
              <AdminField id="a-title" name="title" label={t("admin.asg.fTitle")} required maxLength={200} />
              <AdminField id="a-ins" name="instructions" label={t("admin.asg.fInstructions")} kind="textarea" rows={5} maxLength={10000} />
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminField id="a-max" name="maxScore" label={t("admin.asg.fMax")} kind="number" defaultValue={100} />
                <AdminField id="a-due" name="dueAt" label={t("admin.asg.fDue")} kind="datetime" />
              </div>
            </AdminForm>
          )}
        </Panel>
        <Panel title={t(live ? "class.adm.tasks" : "admin.asg.list")}>
          {assignments.length === 0 ? <p className="text-[16px] text-slate-700">{t(live ? "class.adm.noTasks" : "admin.asg.empty")}</p> : null}
          <ul className="divide-y divide-slate-200">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-[17px] font-medium leading-snug">{a.title}</p>
                  <p className="mt-0.5 text-[15px] leading-relaxed text-slate-600">
                    {live ? [a.slotName ?? t("class.adm.allStudents"), a.topic].filter(Boolean).join(", ") : a.courseTitle}
                    <br />
                    {t("admin.asg.submitted")}: {n(a.submitted)}
                    {a.pending > 0 ? `, ${t("admin.asg.pending")}: ${n(a.pending)}` : ""}
                    {a.dueAt ? <span className="block">{t("portal.assignments.due")}: {formatDateTime(a.dueAt, lang)}</span> : null}
                  </p>
                </div>
                <div className={TOOLS}>
                  <ActionButton
                    action={deleteAssignmentAction.bind(null, a.id)}
                    label={t("admin.delete")}
                    pendingLabel={t("admin.deleting")}
                    errors={errors}
                    confirmText={t(a.submitted > 0 ? "portal2.asg.deleteWith" : "admin.confirmDelete")}
                    confirmLabel={t("admin.confirm")}
                    cancelLabel={t("admin.cancel")}
                    ariaLabel={`${t("admin.delete")}: ${a.title}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
