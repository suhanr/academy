import type { Metadata } from "next";
import { AdminForm } from "@/components/admin/AdminForm";
import { Empty, PageHead } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatDate, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { learnErrors } from "@/server/learning/error-key";
import { submitAssignmentAction } from "@/server/portal/actions";
import { listAssignmentsForStudent, type StudentAssignment } from "@/server/portal/assignments";
import { friendlyTime } from "@/server/portal/when";
import { getSite } from "@/server/site/mode";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())((await getSite()) === "live" ? "class.nav.homework" : "portal.assignments.title") };
}

type Status = "open" | "SUBMITTED" | "GRADED";
const statusOf = (a: StudentAssignment): Status => a.submission?.status ?? "open";
const ORDER: Status[] = ["open", "SUBMITTED", "GRADED"];
const TONE = { open: "text-amber-800", SUBMITTED: "text-brand-700", GRADED: "text-emerald-800" } as const;
const ICON = { open: "clock", SUBMITTED: "mail", GRADED: "check" } as const;

/** Long text of a finished assignment, folded so the mark stays in front. */
function More({ label, text }: { label: string; text: string }) {
  return (
    <details className="open:basis-full">
      <summary className="flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700">
        {label}
        <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
      </summary>
      <p className="mb-3 whitespace-pre-line break-words border-l border-slate-300 pl-4 text-[16px] leading-relaxed text-slate-700">{text}</p>
    </details>
  );
}

export default async function AssignmentsPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const live = (await getSite()) === "live";
  // Still to write first, then waiting for the trainer, then marked.
  const list = (await listAssignmentsForStudent(user.id)).sort((a, b) => ORDER.indexOf(statusOf(a)) - ORDER.indexOf(statusOf(b)));
  const errors = { ...learnErrors(t), "portal.error.graded": t("portal.error.graded") };
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-6">
      <PageHead title={t(live ? "class.nav.homework" : "portal.assignments.title")} intro={t("portal.assignments.intro")} />
      {list.length === 0 ? <Empty>{t("portal.assignments.empty")}</Empty> : null}
      <ul className="space-y-5">
        {list.map((a) => {
          const status = statusOf(a);
          return (
            <li key={a.id} id={`a-${a.id}`} className="scroll-mt-24 bg-white p-5 tb:p-6">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                {live ? null : <p className="text-[15px] text-slate-600">{a.courseTitle}</p>}
                <p className={`inline-flex items-center gap-2 text-[16px] font-medium ${TONE[status]}`}>
                  <Icon name={ICON[status]} className="h-4 w-4" />
                  {t(`portal.assignments.status.${status}` as MessageKey)}
                </p>
              </div>
              <h2 className="mt-1 text-[24px] leading-snug">{a.title}</h2>
              {status !== "GRADED" ? (
                <p className="mt-1.5 flex flex-wrap gap-x-5 text-[16px] text-slate-700">
                  <span>
                    {t("portal.assignments.max")}: {n(a.maxScore)}
                  </span>
                  {a.dueAt ? (
                    <span>
                      {t("portal.assignments.due")}: {friendlyTime(a.dueAt, lang)}
                    </span>
                  ) : null}
                </p>
              ) : null}

              {a.submission?.status === "GRADED" ? (
                <div className="mt-5 border-l-4 border-brand-600 bg-paper p-5">
                  <p className="jost text-[36px] leading-none!">
                    {n(a.submission.score ?? 0)}/{n(a.maxScore)}
                  </p>
                  <h3 className="mt-4 text-[16px] font-medium">{t("portal.assignments.feedback")}</h3>
                  <p className="mt-1 whitespace-pre-line break-words text-[17px] leading-relaxed">{a.submission.feedback || t("portal2.mark.noWords")}</p>
                </div>
              ) : null}
              {a.instructions && status !== "GRADED" ? <p className="mt-4 whitespace-pre-line break-words text-[17px] leading-relaxed">{a.instructions}</p> : null}

              {a.submission?.status === "GRADED" ? (
                <div className="mt-3 flex flex-wrap gap-x-8">
                  {a.instructions ? <More label={t("portal2.mark.task")} text={a.instructions} /> : null}
                  <More label={t("portal2.asg.mine")} text={a.submission.body} />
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
                  <label htmlFor={`body-${a.id}`} className="block text-[16px] font-medium">
                    {t("portal.assignments.answer")}
                  </label>
                  <textarea
                    id={`body-${a.id}`}
                    name="body"
                    rows={7}
                    required
                    maxLength={20000}
                    defaultValue={a.submission?.body ?? ""}
                    aria-describedby={a.submission ? `sent-${a.id}` : undefined}
                    className="block w-full border border-slate-300 bg-white px-3.5 py-2.5 text-[17px] leading-relaxed focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                  />
                  {a.submission ? (
                    <p id={`sent-${a.id}`} className="text-[15px] text-slate-600">
                      {t("portal2.asg.sent").replace("{date}", formatDate(a.submission.submittedAt, lang))}
                    </p>
                  ) : null}
                </AdminForm>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
