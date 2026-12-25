import Link from "next/link";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Panel } from "@/components/portal/Shell";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { answerQuestionAction } from "@/server/study/admin-actions";
import { listQuestions, QUESTION_LIMITS, type AdminQuestionRow } from "@/server/study/questions";

export default async function AdminQuestionsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const { open, answered } = await listQuestions();

  const answerForm = (q: AdminQuestionRow) => (
    <AdminForm
      action={answerQuestionAction.bind(null, q.id)}
      submitLabel={t(q.answeredAt ? "admin.questions.save" : "admin.questions.send")}
      pendingLabel={t("admin.working")}
      successMessage={t("admin.questions.saved")}
      errors={errors}
      className="space-y-3"
    >
      <AdminField id={`answer-${q.id}`} name="answer" label={t("admin.questions.label")} kind="textarea" rows={4} required maxLength={QUESTION_LIMITS.answer} defaultValue={q.answer} />
    </AdminForm>
  );
  const item = (q: AdminQuestionRow) => (
    <li key={q.id} className="border border-slate-200 p-4 tb:p-5">
      <p className="break-words text-[15px] text-slate-600">
        <span className="font-medium text-slate-950">{q.student.name}</span> ({q.student.email}), {formatDateTime(q.createdAt, lang)}
      </p>
      <p className="mt-1 break-words text-[15px] text-slate-600">
        <Link href={`/admin/courses/${encodeURIComponent(q.lesson.courseId)}/lessons/${encodeURIComponent(q.lesson.id)}`} className="font-medium text-brand-700 hover:underline">
          {q.lesson.title}
        </Link>
        , {q.lesson.courseTitle}
        {q.positionSec === null ? "" : `, ${t("admin.questions.at").replace("{time}", formatDuration(q.positionSec, lang))}`}
      </p>
      <p className="mt-3 whitespace-pre-wrap break-words border-l-4 border-brand-600 bg-brand-50 px-4 py-3 text-[17px] leading-relaxed">{q.body}</p>
      {q.answeredAt ? (
        <>
          <p className="mt-3 whitespace-pre-wrap break-words text-[16px] leading-relaxed">{q.answer}</p>
          <details className="mt-2">
            <summary className="flex min-h-11 w-fit items-center text-[15px] font-medium text-brand-700 hover:underline">{t("admin.questions.edit")}</summary>
            <div className="pt-2">{answerForm(q)}</div>
          </details>
        </>
      ) : (
        <div className="mt-4">{answerForm(q)}</div>
      )}
    </li>
  );

  return (
    <main className="space-y-5">
      <h1 className="text-3xl">{t("admin.questions.title")}</h1>
      <Panel title={`${t("admin.questions.open")} (${formatNumber(open.length, lang)})`}>
        {open.length === 0 ? <p className="text-slate-600">{t("admin.questions.empty")}</p> : <ul className="space-y-4">{open.map(item)}</ul>}
      </Panel>
      {answered.length > 0 ? (
        <Panel title={`${t("admin.questions.answered")} (${formatNumber(answered.length, lang)})`}>
          <ul className="space-y-4">{answered.map(item)}</ul>
        </Panel>
      ) : null}
    </main>
  );
}
