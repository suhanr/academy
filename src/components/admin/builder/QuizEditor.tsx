"use client";

import { useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Grip, move, useDnd } from "@/components/ui/dnd";
import type { QuizData } from "@/server/builder/content";
import { QUIZ_LIMITS } from "@/server/learning/quiz-text";
import { FIELD, NumberField, QUIET, Trash } from "./bits";
import { useBuilder, useEnv, type BuilderKey } from "./context";
import { blankRow, isBlank, problemOf, quizForm, quizInput, readPasted, type QuizForm, type QuizProblem, type QuizRow } from "./quiz-form";

const PROBLEM: Record<QuizProblem, BuilderKey> = { text: "builder.quiz.needText", options: "builder.quiz.needOptions", correct: "builder.quiz.needCorrect" };

export function QuizEditor({ lessonId, quiz }: { lessonId: string; quiz: QuizData | null }) {
  const { store, t, num } = useEnv();
  const [form, setForm] = useState(() => (store.state.drafts[`${lessonId}/QUIZ`]?.form as QuizForm | undefined) ?? quizForm(quiz));
  const students = useBuilder((s) => s.course.info[lessonId]?.students ?? 0);
  const [pasted, setPasted] = useState("");
  const [bad, setBad] = useState(0);

  const change = (next: QuizForm) => {
    setForm(next);
    const input = quizInput(next);
    // Nothing written at all: there is no work to keep.
    if (!input && !quiz && next.rows.every(isBlank)) store.drop(lessonId, "QUIZ");
    else store.edit(lessonId, "QUIZ", next, input);
  };
  const setRow = (id: string, patch: Partial<QuizRow>) => change({ ...form, rows: form.rows.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  const shift = (from: number, gap: number) => change({ ...form, rows: move(form.rows, from, gap) });
  const { start, drag, over, ghost } = useDnd((d, to) => {
    const now = store.state.drafts[`${lessonId}/QUIZ`]?.form as QuizForm | undefined;
    const rows = (now ?? form).rows;
    change({ ...(now ?? form), rows: move(rows, rows.findIndex((q) => q.id === d.id), to.index) });
  });
  const ready = form.rows.filter((q) => !isBlank(q) && !problemOf(q)).length;

  return (
    <div className="space-y-3">
      {ghost}
      {students > 0 ? <p className="bg-white p-4 text-[15px] text-slate-700">{t("builder.keepsPass")}</p> : null}
      <ol data-list="questions" data-accepts="question" className="space-y-3">
        {form.rows.map((q, i) => (
          <li key={q.id} data-row="question" className={`relative flex bg-white ${drag?.id === q.id ? "opacity-40" : ""}`}>
            {over?.index === i ? <span className="absolute inset-x-0 -top-[8px] h-[3px] bg-brand-600" /> : null}
            {over?.index === i + 1 && i === form.rows.length - 1 ? <span className="absolute inset-x-0 -bottom-[8px] h-[3px] bg-brand-600" /> : null}
            <Grip
              id={`grip-${q.id}`}
              label={t("builder.quiz.move", { n: i + 1 })}
              className="self-start! h-14"
              onPointerDown={start({ kind: "question", id: q.id, label: q.text.trim() || t("builder.quiz.n", { n: i + 1 }) })}
              onKeyDown={(e) => {
                const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                if (!by || !form.rows[i + by]) return;
                e.preventDefault();
                shift(i, by < 0 ? i - 1 : i + 2);
                requestAnimationFrame(() => document.getElementById(`grip-${q.id}`)?.focus());
              }}
            />
            <Question row={q} n={i + 1} onChange={(p) => setRow(q.id, p)} onDelete={() => change({ ...form, rows: form.rows.length > 1 ? form.rows.filter((x) => x.id !== q.id) : [blankRow()] })} />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={form.rows.length >= QUIZ_LIMITS.maxQuestions}
          onClick={() => {
            const row = blankRow();
            change({ ...form, rows: [...form.rows, row] });
            requestAnimationFrame(() => document.getElementById(`text-${row.id}`)?.focus());
          }}
          className="btn-gloss disabled:opacity-50"
        >
          <Icon name="plus" className="h-4 w-4" />
          {t("builder.quiz.add")}
        </button>
        <p role="status" className="text-[15px] text-slate-700">{t("builder.quiz.ready", { n: ready })}</p>
      </div>

      <fieldset className="grid gap-5 bg-white p-5 tb:grid-cols-3">
        <legend className="sr-only">{t("builder.quiz.rules")}</legend>
        <NumberField label={t("builder.quiz.pass")} unit="%" min={1} max={100} value={form.pass} onChange={(pass) => change({ ...form, pass })} />
        <div>
          <NumberField label={t("builder.quiz.limit")} unit={t("builder.minutes.unit")} min={1} max={600} value={form.limit} placeholder={t("builder.none")} onChange={(limit) => change({ ...form, limit })} />
          <p className="mt-1.5 text-[15px] leading-snug text-slate-600">{t("builder.quiz.limitHint")}</p>
        </div>
        <div>
          <NumberField label={t("builder.quiz.negative")} unit="%" min={1} max={100} value={form.negative} placeholder={t("builder.none")} onChange={(negative) => change({ ...form, negative })} />
          <p className="mt-1.5 text-[15px] leading-snug text-slate-600">{t("builder.quiz.negativeHint")}</p>
        </div>
      </fieldset>

      <details className="group bg-white">
        <summary className="flex min-h-12 items-center justify-between px-5 text-[16px] font-medium text-brand-600">
          {t("builder.quiz.paste")}
          <Icon name="chevronDown" className="h-5 w-5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="space-y-3 px-5 pb-5">
          <p className="text-[15px] text-slate-700">{t("builder.quiz.pasteHint")}</p>
          <pre className="whitespace-pre-wrap bg-paper p-3 font-sans text-[15px]">{t("builder.quiz.pasteExample")}</pre>
          <textarea rows={7} value={pasted} aria-label={t("builder.quiz.paste")} onChange={(e) => { setPasted(e.target.value); setBad(0); }} className={FIELD} />
          {bad ? <p role="alert" className="text-[15px] text-rose-700">{t("builder.quiz.pasteBad", { n: num(bad) })}</p> : null}
          <button
            type="button"
            disabled={!pasted.trim()}
            onClick={() => {
              const read = readPasted(pasted);
              if ("bad" in read) return setBad(read.bad);
              change({ ...form, rows: [...form.rows.filter((q) => !isBlank(q)), ...read.rows].slice(0, QUIZ_LIMITS.maxQuestions) });
              setPasted("");
            }}
            className="btn-gloss disabled:opacity-50"
          >
            {t("builder.quiz.pasteAdd")}
          </button>
        </div>
      </details>
    </div>
  );
}

function Question({ row, n, onChange, onDelete }: { row: QuizRow; n: number; onChange: (patch: Partial<QuizRow>) => void; onDelete: () => void }) {
  const { t } = useEnv();
  const problem = problemOf(row);
  const [explain, setExplain] = useState(row.explanation !== "");
  const setOption = (i: number, text: string) => onChange({ options: row.options.map((o, k) => (k === i ? text : o)) });
  /** Enter goes on to the next answer, so a question can be typed without the mouse. */
  const toOption = (e: KeyboardEvent, i: number) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    document.getElementById(`option-${row.id}-${i}`)?.focus();
  };
  return (
    <div className="min-w-0 flex-1 pb-4 pr-2 pt-2">
      <div className="flex items-start gap-1">
        <textarea id={`text-${row.id}`} rows={1} value={row.text} maxLength={QUIZ_LIMITS.maxText} aria-label={t("builder.quiz.n", { n })} placeholder={t("builder.quiz.text", { n })} onChange={(e) => onChange({ text: e.target.value.replace(/\n/g, " ") })} onKeyDown={(e) => toOption(e, 0)} className={`${FIELD} min-h-12 resize-none text-[17px]! font-medium [field-sizing:content]`} />
        <Trash label={t("builder.quiz.delete", { n })} onClick={onDelete} />
      </div>
      <p className="mt-3 text-[15px] text-slate-600">{t("builder.quiz.pick")}</p>
      <ul className="mt-1.5 space-y-1.5">
        {row.options.map((o, i) => {
          const right = row.correct === i;
          return (
            <li key={i} className={`flex items-center gap-1 pr-1 ${right ? "bg-emerald-50 outline outline-emerald-600" : "bg-paper"}`}>
              <label className="grid h-12 w-11 shrink-0 cursor-pointer place-items-center">
                <input type="radio" name={`right-${row.id}`} checked={right} onChange={() => onChange({ correct: i })} aria-label={t("builder.quiz.right", { n: i + 1 })} className="h-5 w-5 accent-emerald-600" />
              </label>
              <input value={o} maxLength={QUIZ_LIMITS.maxText} aria-label={t("builder.quiz.option", { n: i + 1 })} placeholder={t("builder.quiz.option", { n: i + 1 })} id={`option-${row.id}-${i}`} onChange={(e) => setOption(i, e.target.value)} onKeyDown={(e) => toOption(e, i + 1)} className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-slate-400 focus:underline focus:decoration-brand-600 focus:decoration-2 focus:underline-offset-8" />
              {right ? <span className="hidden shrink-0 px-1 text-[14px] font-medium text-emerald-700 tb:inline">{t("builder.quiz.rightTag")}</span> : null}
              {row.options.length > QUIZ_LIMITS.minOptions ? (
                <button type="button" aria-label={t("builder.quiz.optionDelete", { n: i + 1 })} onClick={() => onChange({ options: row.options.filter((_, k) => k !== i), correct: right ? -1 : row.correct > i ? row.correct - 1 : row.correct })} className="grid h-11 w-9 shrink-0 cursor-pointer place-items-center text-slate-400 hover:text-rose-600"><Icon name="close" className="h-4 w-4" /></button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="mt-1 flex flex-wrap">
        {row.options.length < QUIZ_LIMITS.maxOptions ? <button type="button" onClick={() => onChange({ options: [...row.options, ""] })} className={QUIET}><Icon name="plus" className="h-4 w-4" />{t("builder.quiz.optionAdd")}</button> : null}
        {explain ? null : <button type="button" onClick={() => setExplain(true)} className={QUIET}><Icon name="plus" className="h-4 w-4" />{t("builder.quiz.explain")}</button>}
      </div>
      {explain ? (
        <label className="mt-2 block">
          <span className="mb-1 block text-[15px] font-medium">{t("builder.quiz.explainLabel")}</span>
          <textarea rows={2} value={row.explanation} maxLength={1000} onChange={(e) => onChange({ explanation: e.target.value })} className={`${FIELD} resize-none [field-sizing:content]`} />
        </label>
      ) : null}
      {problem ? <p className="mt-2 flex items-center gap-2 text-[15px] text-slate-700"><Icon name="help" className="h-4 w-4 text-brand-600" />{t(PROBLEM[problem])}</p> : null}
    </div>
  );
}
