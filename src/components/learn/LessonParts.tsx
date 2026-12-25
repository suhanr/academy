import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Icon } from "@/components/ui/Icon";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import { bookLiveSessionAction, cancelBookingAction } from "@/server/learning/actions";
import { JOIN_WINDOW_BEFORE_MS, type StudentLiveRow } from "@/server/learning/live";
import type { LessonView } from "@/server/learning/queries";
import { addNoteAction, askQuestionAction, deleteNoteAction, reportLessonAction } from "@/server/study/actions";
import { NOTE_LIMITS } from "@/server/study/notes";
import { QUESTION_LIMITS, type LessonQuestionRow } from "@/server/study/questions";
import { REPORT_LIMITS } from "@/server/study/reports";
import { AskPanel } from "./AskPanel";
import { LearnActionButton } from "./CompleteButton";

// The plain parts of a lesson page, rendered on the server.

/** What every part needs to speak the student's language. */
export type Speak = { t: (key: MessageKey) => string; lang: Lang; errors: Record<string, string> };

const field = "block w-full border border-slate-300 bg-white p-4 text-[17px] leading-relaxed outline-none focus:border-brand-600";

function fileSize(bytes: number, lang: Lang): string {
  const mb = bytes >= 1024 * 1024;
  const format = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", { style: "unit", unit: mb ? "megabyte" : "kilobyte", maximumFractionDigits: mb ? 1 : 0 });
  return format.format(Math.max(1, bytes / (mb ? 1024 * 1024 : 1024)));
}

export function LessonFiles({ files, t, lang }: { files: LessonView["files"] } & Speak) {
  return (
    <section aria-labelledby="files-title">
      <h2 id="files-title" className="font-sans text-[20px] font-medium">
        {t("classroom.files")}
      </h2>
      <ul className="mt-3 space-y-2">
        {files.map((f) => (
          <li key={f.id}>
            <a href={`/api/lesson-files/${encodeURIComponent(f.id)}`} download className="group flex min-h-16 items-center gap-4 bg-[#0a1832] px-4 py-3 hover:bg-[#10224a]">
              <Icon name="file" className="h-5 w-5 text-sky" />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[17px] leading-snug">{f.title || f.fileName}</span>
                <span className="block break-all text-[14px] text-white/60">
                  {f.title ? `${f.fileName}, ` : ""}
                  {fileSize(f.sizeBytes, lang)}
                </span>
              </span>
              <span className="shrink-0 text-[15px] font-medium text-sky group-hover:underline">{t("classroom.download")}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LessonLive({ sessions, t, lang, errors }: { sessions: StudentLiveRow[] } & Speak) {
  const minutes = formatNumber(Math.round(JOIN_WINDOW_BEFORE_MS / 60_000), lang);
  return (
    <section aria-labelledby="live-title">
      <h2 id="live-title" className="font-sans text-[20px] font-medium">
        {t("classroom.live")}
      </h2>
      <ul className="mt-3 space-y-2">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-col gap-4 bg-white p-5 text-slate-950 tb:flex-row tb:items-center tb:justify-between">
            <div className="min-w-0">
              <p className="break-words text-[18px] font-medium leading-snug">{s.title}</p>
              <p className="mt-1 text-[16px] text-slate-700">
                {formatDateTime(s.startsAt, lang)}, {formatNumber(s.durationMin, lang)} {t("admin.lessons.minutes")}
              </p>
              {s.description ? <p className="mt-2 whitespace-pre-line break-words text-[16px] text-slate-700">{s.description}</p> : null}
              {s.booked && !s.cancelled ? (
                <p className="mt-2 flex items-center gap-2 text-[16px] font-medium text-brand-700">
                  <Icon name="check" className="h-4 w-4" />
                  {t("live.booked")}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-col gap-2 tb:max-w-56 tb:items-end tb:text-right">
              {s.cancelled ? (
                <p className="font-medium text-rose-700">{t("live.cancelled")}</p>
              ) : s.booked ? (
                <>
                  {s.joinUrl ? (
                    <a href={s.joinUrl} target="_blank" rel="noopener noreferrer" className="btn-gloss">
                      {t("live.join")}
                    </a>
                  ) : (
                    <p className="text-[15px] text-slate-600">
                      {t("live.joinLater")} ({minutes} {t("admin.lessons.minutes")})
                    </p>
                  )}
                  {s.canCancel ? <LearnActionButton action={cancelBookingAction.bind(null, s.id)} label={t("live.cancelSeat")} pendingLabel={t("learn.working")} errors={errors} variant="secondary" /> : null}
                </>
              ) : s.seatsLeft > 0 ? (
                <>
                  <LearnActionButton action={bookLiveSessionAction.bind(null, s.id)} label={t("live.book")} pendingLabel={t("learn.working")} errors={errors} />
                  <p className="text-[15px] text-slate-600">
                    {formatNumber(s.seatsLeft, lang)} {t("live.seatsLeft")}
                  </p>
                </>
              ) : (
                <p className="font-medium text-slate-600">{t("live.full")}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LessonNotes({ lessonId, notes, t, lang, errors }: { lessonId: string; notes: Array<{ id: string; body: string; createdAt: Date }> } & Speak) {
  return (
    <>
      <AdminForm action={addNoteAction.bind(null, lessonId)} submitLabel={t("notes.add")} pendingLabel={t("learn.working")} successMessage={t("classroom.note.saved")} errors={errors} resetOnSuccess>
        <div>
          <label htmlFor="note-body" className="text-[20px] font-medium">
            {t("classroom.note.title")}
          </label>
          <p className="mt-1 text-[16px] text-slate-600">{t("classroom.note.private")}</p>
          <textarea id="note-body" name="body" rows={5} required maxLength={NOTE_LIMITS.maxLength} placeholder={t("classroom.note.placeholder")} className={`mt-4 ${field}`} />
        </div>
      </AdminForm>
      {notes.length > 0 ? (
        <ul className="mt-8 space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-4 bg-white p-4">
              <div className="min-w-0">
                <p className="whitespace-pre-wrap break-words text-[17px] leading-relaxed">{n.body}</p>
                <p className="mt-2 text-[14px] text-slate-600">{formatDateTime(n.createdAt, lang)}</p>
              </div>
              <ActionButton action={deleteNoteAction.bind(null, n.id)} label={t("notes.delete")} pendingLabel={t("learn.working")} errors={errors} />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function LessonQuestions({ lessonId, questions, t, lang, errors }: { lessonId: string; questions: LessonQuestionRow[] } & Speak) {
  return (
    <>
      <AskPanel
        ask={askQuestionAction.bind(null, lessonId)}
        maxLength={QUESTION_LIMITS.body}
        lang={lang}
        errors={errors}
        labels={{
          titleAt: t("classroom.ask.titleAt"),
          title: t("classroom.ask.title"),
          intro: t("classroom.ask.intro"),
          withPlace: t("classroom.ask.withPlace"),
          label: t("classroom.ask.label"),
          placeholder: t("classroom.ask.placeholder"),
          send: t("classroom.ask.send"),
          sent: t("classroom.ask.sent"),
          pending: t("learn.working"),
        }}
      />
      {questions.length > 0 ? (
        <section aria-labelledby="my-questions" className="mt-10">
          <h3 id="my-questions" className="font-sans text-[18px] font-medium">
            {t("classroom.ask.mine")}
          </h3>
          <ul className="mt-3 space-y-3">
            {questions.map((q) => (
              <li key={q.id} className="bg-white p-4 tb:p-5">
                <p className="text-[14px] text-slate-600">
                  {q.positionSec === null ? "" : `${t("classroom.ask.at").replace("{time}", formatDuration(q.positionSec, lang))}, `}
                  {formatDateTime(q.createdAt, lang)}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-[17px] leading-relaxed">{q.body}</p>
                {q.answeredAt ? (
                  <div className="mt-4 border-l-4 border-brand-600 bg-brand-50 px-4 py-3">
                    <p className="text-[15px] font-medium text-brand-700">{t("classroom.ask.answer")}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[17px] leading-relaxed">{q.answer}</p>
                  </div>
                ) : (
                  <p className="mt-3 flex items-center gap-2 text-[15px] text-slate-600">
                    <Icon name="clock" className="h-4 w-4" />
                    {t("classroom.ask.waiting")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export function ReportMistake({ lessonId, t, errors }: { lessonId: string } & Speak) {
  return (
    <details className="group open:bg-paper open:text-slate-950">
      <summary className="flex min-h-11 w-fit items-center gap-2 text-[15px] text-white/70 hover:text-white group-open:px-5 group-open:pt-4 group-open:text-slate-950 tb:group-open:px-8">
        <Icon name="help" className="h-4 w-4" />
        {t("report.summary")}
      </summary>
      <div className="space-y-4 px-5 pb-6 pt-2 tb:px-8 tb:pb-8">
        <p className="text-[16px] text-slate-700">{t("report.intro")}</p>
        <AdminForm action={reportLessonAction.bind(null, lessonId)} submitLabel={t("report.submit")} pendingLabel={t("learn.working")} successMessage={t("report.sent")} errors={errors} resetOnSuccess>
          <AdminField id="report-message" name="message" label={t("report.label")} kind="textarea" rows={4} required maxLength={REPORT_LIMITS.maxLength} />
        </AdminForm>
      </div>
    </details>
  );
}
