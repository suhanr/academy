"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { LearnResult } from "@/server/learning/actions";
import type { QuizResult } from "@/server/learning/quiz";

type Labels = {
  title: string;
  passMark: string;
  submit: string;
  pending: string;
  retry: string;
  scoreLabel: string;
  passed: string;
  notPassed: string;
  right: string;
  wrong: string;
  unanswered: string;
  alreadyPassed: string;
};

// Client component: the questions never include the right answers; scoring happens on the server.
export function QuizRunner({
  questions,
  passed,
  action,
  labels,
  errors,
}: {
  questions: Array<{ id: string; text: string; options: string[] }>;
  passed: boolean;
  action: (answers: number[]) => Promise<LearnResult<{ result: QuizResult }>>;
  labels: Labels;
  errors: Record<string, string>;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await action(answers);
        if (res.ok) {
          setResult(res.result);
          if (res.result.passed) router.refresh();
        } else setError(errors[res.error] ?? errors["error.generic"] ?? "");
      } catch {
        setError(errors["error.generic"] ?? "");
      }
    });
  }

  function retry() {
    setResult(null);
    setAnswers(questions.map(() => -1));
  }

  return (
    <section aria-labelledby="quiz-title" className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="quiz-title" className="text-xl font-semibold">
          {labels.title}
        </h2>
        <span className="text-sm text-slate-600">{labels.passMark}</span>
      </div>
      {passed && !result ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{labels.alreadyPassed}</p> : null}
      <ol className="space-y-6">
        {questions.map((q, qi) => (
          <li key={q.id}>
            <fieldset disabled={pending || result !== null} className="space-y-2">
              <legend className="font-medium">
                {qi + 1}. {q.text}
              </legend>
              {q.options.map((option, oi) => (
                <label key={oi} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50 has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50">
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    checked={answers[qi] === oi}
                    onChange={() => setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))}
                    className="mt-1"
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>
            {result ? (
              <p
                className={`mt-2 text-sm ${result.results[qi]?.correct ? "text-emerald-700" : answers[qi] === -1 ? "text-amber-700" : "text-red-700"}`}
              >
                {result.results[qi]?.correct ? labels.right : answers[qi] === -1 ? labels.unanswered : labels.wrong}
                {result.results[qi]?.explanation ? ` — ${result.results[qi]?.explanation}` : ""}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      {error ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {result ? (
        <div className="space-y-3">
          <p
            role="status"
            className={`rounded-lg p-3 font-medium ${result.passed ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}
          >
            {labels.scoreLabel}: {result.scorePercent}% — {result.passed ? labels.passed : labels.notPassed}
          </p>
          {!result.passed ? (
            <button type="button" onClick={retry} className="rounded-lg border border-slate-300 px-4 py-2 font-medium hover:bg-slate-50">
              {labels.retry}
            </button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={submit}
          disabled={pending || answers.some((a) => a === -1)}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {pending ? labels.pending : labels.submit}
        </button>
      )}
    </section>
  );
}
