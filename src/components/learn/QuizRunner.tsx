"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { LearnResult } from "@/server/learning/actions";
import type { QuizResult, QuizTimer } from "@/server/learning/quiz";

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
  // Timed mock test (only used when `timed` is passed).
  timedIntro: string;
  start: string;
  timeLeft: string;
  timeUp: string;
  submitAnyway: string;
  tally: string;
};

/** A timed quiz: `start` asks the server for the attempt's clock; the page shows the rules. */
type Timed = { start: () => Promise<LearnResult<{ timer: QuizTimer | null }>> };

function clock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Client component: the questions never include the right answers; scoring happens on the server.
export function QuizRunner({
  questions,
  passed,
  action,
  timed,
  labels,
  errors,
}: {
  questions: Array<{ id: string; text: string; options: string[] }>;
  passed: boolean;
  action: (answers: number[]) => Promise<LearnResult<{ result: QuizResult }>>;
  timed?: Timed;
  labels: Labels;
  errors: Record<string, string>;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Timed attempts: the clock is the server's. `endAt` is when it runs out on this browser's clock.
  const [running, setRunning] = useState(timed === undefined);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const left = endAt === null ? null : Math.max(0, Math.ceil((endAt - now) / 1000));

  useEffect(() => {
    if (endAt === null || result !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [endAt, result]);

  function begin() {
    if (!timed) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await timed.start();
        if (!res.ok) {
          setError(errors[res.error] ?? errors["error.generic"] ?? "");
          return;
        }
        const t = Date.now();
        setNow(t);
        setEndAt(res.timer ? t + res.timer.remainingSec * 1000 : null);
        setRunning(true);
      } catch {
        setError(errors["error.generic"] ?? "");
      }
    });
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await action(answers);
        if (res.ok) {
          setResult(res.result);
          if (res.result.passed) router.refresh();
        } else {
          setError(errors[res.error] ?? errors["error.generic"] ?? "");
          if (timed && res.error === "learn.error.timeUp") {
            // The server's clock ran out first: back to the start screen for a fresh attempt.
            setRunning(false);
            setEndAt(null);
            setAnswers(questions.map(() => -1));
          }
        }
      } catch {
        setError(errors["error.generic"] ?? "");
      }
    });
  }

  function retry() {
    setResult(null);
    setAnswers(questions.map(() => -1));
    if (timed) {
      setRunning(false);
      setEndAt(null);
    }
  }

  // When the clock reaches zero the attempt is sent as it stands (unanswered questions score 0).
  const expired = left === 0 && result === null && !pending && !error;
  useEffect(() => {
    if (!expired) return;
    const id = setTimeout(submit, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- submit reads the latest answers on this render
  }, [expired]);

  return (
    <section aria-labelledby="quiz-title" className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="quiz-title" className="text-xl font-semibold">
          {labels.title}
        </h2>
        <span className="flex items-center gap-3 text-sm text-slate-600">
          {left !== null && result === null ? (
            <span role="timer" aria-label={labels.timeLeft} className={`rounded-md px-2 py-1 font-mono text-base font-semibold tabular-nums ${left <= 60 ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-800"}`}>
              {clock(left)}
            </span>
          ) : null}
          {labels.passMark}
        </span>
      </div>
      {timed && !running ? (
        <div className="space-y-3">
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{labels.timedIntro}</p>
          {result === null && error ? (
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          ) : null}
          <button type="button" onClick={begin} disabled={pending} className="rounded-lg bg-brand-600 px-5 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            {pending ? labels.pending : labels.start}
          </button>
        </div>
      ) : (
      <>
      {passed && !result ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{labels.alreadyPassed}</p> : null}
      <ol className="space-y-6">
        {questions.map((q, qi) => (
          <li key={q.id}>
            <fieldset disabled={pending || result !== null} className="space-y-2">
              <legend className="font-medium">
                {qi + 1}. {q.text}
              </legend>
              {q.options.map((option, oi) => (
                <label key={oi} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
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
          {timed ? <p className="text-sm text-slate-700">{labels.tally.replace("{right}", String(result.right)).replace("{wrong}", String(result.wrong)).replace("{blank}", String(result.unanswered))}</p> : null}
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
          disabled={pending || (!timed && answers.some((a) => a === -1))}
          className="rounded-lg bg-brand-600 px-5 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {pending ? labels.pending : timed && answers.some((a) => a === -1) ? labels.submitAnyway : labels.submit}
        </button>
      )}
      </>
      )}
    </section>
  );
}
