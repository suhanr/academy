import { AdminForm } from "@/components/admin/AdminForm";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { learnErrors } from "@/server/learning/error-key";
import { submitAssignmentAction } from "@/server/portal/actions";
import { listAssignmentsForStudent } from "@/server/portal/assignments";

export const metadata = { title: "Assignments" };

export default async function AssignmentsPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const list = await listAssignmentsForStudent(user.id);
  const errors = { ...learnErrors(t), "portal.error.graded": t("portal.error.graded") };
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl">{t("portal.assignments.title")}</h1>
        <p className="mt-2 max-w-2xl text-slate-600">{t("portal.assignments.intro")}</p>
      </div>
      {list.length === 0 ? <p className="rounded-md border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">{t("portal.assignments.empty")}</p> : null}
      <ul className="space-y-4">
        {list.map((a) => {
          const status = a.submission ? a.submission.status : "open";
          const badge = status === "GRADED" ? "bg-emerald-100 text-emerald-800" : status === "SUBMITTED" ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-800";
          return (
            <li key={a.id} className="rounded-md border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="mono text-slate-500">{a.courseTitle}</p>
                  <h2 className="mt-1 text-xl">{a.title}</h2>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge}`}>{t(`portal.assignments.status.${status}` as MessageKey)}</span>
              </div>
              <p className="mt-2 flex flex-wrap gap-x-5 text-sm text-slate-600">
                <span>
                  {t("portal.assignments.max")}: {n(a.maxScore)}
                </span>
                {a.dueAt ? (
                  <span>
                    {t("portal.assignments.due")}: {formatDateTime(a.dueAt, lang)}
                  </span>
                ) : null}
              </p>
              {a.instructions ? <p className="mt-4 whitespace-pre-line text-slate-800">{a.instructions}</p> : null}

              {a.submission?.status === "GRADED" ? (
                <div className="mt-5 space-y-3">
                  <div className="rounded-sm bg-slate-50 p-4 text-sm">
                    <p className="mono text-slate-500">{t("portal.assignments.answer")}</p>
                    <p className="mt-1 whitespace-pre-line break-words">{a.submission.body}</p>
                  </div>
                  <div className="rounded-sm border border-emerald-300 bg-emerald-50 p-4">
                    <p className="font-[family-name:var(--font-display)] text-3xl text-emerald-700">
                      {n(a.submission.score ?? 0)} / {n(a.maxScore)}
                    </p>
                    {a.submission.feedback ? (
                      <>
                        <p className="mono mt-3 text-emerald-800">{t("portal.assignments.feedback")}</p>
                        <p className="mt-1 whitespace-pre-line text-sm text-emerald-950">{a.submission.feedback}</p>
                      </>
                    ) : null}
                  </div>
                </div>
              ) : (
                <AdminForm
                  action={submitAssignmentAction.bind(null, a.id)}
                  submitLabel={a.submission ? t("portal.assignments.update") : t("portal.assignments.submit")}
                  pendingLabel={t("portal.assignments.saving")}
                  successMessage={t("portal.assignments.saved")}
                  errors={errors}
                  className="mt-5 space-y-3"
                >
                  <label htmlFor={`body-${a.id}`} className="block text-sm font-medium">
                    {t("portal.assignments.answer")}
                  </label>
                  <textarea
                    id={`body-${a.id}`}
                    name="body"
                    rows={6}
                    required
                    maxLength={20000}
                    defaultValue={a.submission?.body ?? ""}
                    className="block w-full rounded-sm border border-slate-300 bg-white px-3.5 py-2.5 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                  />
                </AdminForm>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
