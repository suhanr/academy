"use client";

import { useEffect, useState, useTransition } from "react";
import { formatDuration, formatNumber } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import type { LearnResult } from "@/server/learning/actions";
import type { QuizResult, QuizTimer } from "@/server/learning/quiz";
import { NextLink, type AfterPass } from "./practice/shared";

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
  submitAnyway: string;
  tally: string;
};

/** A timed quiz: `start` asks the server for the attempt's clock; the page shows the rules. */
type Timed = { start: () => Promise<LearnResult<{ timer: QuizTimer | null }>> };


// Client component: the questions never include the right answers; scoring happens on the server.
export function QuizRunner({
  questions,
  passed,
  action,
  timed,
  after,
  labels,
  errors,
  lang,
}: {
  questions: Array<{ id: string; text: string; options: string[] }>;
  passed: boolean;
  action: (answers: number[]) => Promise<LearnResult<{ result: QuizResult }>>;
  timed?: Timed;
  /** What to say after passing, and the way to the next lesson when it is open. */
  after: AfterPass;
  labels: Labels;
  errors: Record<string, string>;
  lang: Lang;
}) {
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
        if (res.ok) setResult(res.result);
        else {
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

  const num = (n: number) => formatNumber(n, lang);
  const missing = answers.filter((a) => a === -1).length;
  const alert = error ? (
    <p role="alert" className="border-l-4 border-rose-600 bg-white px-4 py-3 text-[16px] text-rose-800">
      {error}
    </p>
  ) : null;

  return (
    <section aria-labelledby="quiz-title" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="quiz-title" className="font-sans text-[22px] font-medium leading-snug">
          {labels.title}
        </h2>
        <p className="text-[16px] text-slate-600">{labels.passMark}</p>
      </div>
      {left !== null && result === null ? (
        // Stays in sight while the student works through the questions.
        <p role="timer" aria-label={labels.timeLeft} className={`sticky top-16 z-10 flex items-center justify-between px-4 py-2 text-[17px] font-medium tabular-nums text-white ${left <= 60 ? "bg-rose-700" : "bg-ink"}`}>
          <span className="text-[15px] font-normal text-white/80">{labels.timeLeft}</span>
          {formatDuration(left, lang)}
        </p>
      ) : null}
      {timed && !running ? (
        <div className="space-y-5">
          <p className="border-l-4 border-brand-600 bg-white px-5 py-4 text-[17px] leading-relaxed">{labels.timedIntro}</p>
          {alert}
          <button type="button" onClick={begin} disabled={pending} className="btn-gloss h-[50px] cursor-pointer disabled:opacity-60">
            {pending ? labels.pending : labels.start}
          </button>
        </div>
      ) : (
        <>
          {passed && !result ? <p className="border-l-4 border-brand-600 bg-white px-5 py-4 text-[16px]">{labels.alreadyPassed}</p> : null}
          <ol className="space-y-8">
            {questions.map((q, qi) => {
              const mark = result?.results[qi];
              return (
                <li key={q.id}>
                  <fieldset disabled={pending || result !== null}>
                    <legend className="flex gap-3 text-[18px] font-medium leading-snug">
                      <span className="text-brand-600">{num(qi + 1)}</span>
                      <span className="min-w-0 break-words">{q.text}</span>
                    </legend>
                    <div className="mt-3 space-y-2">
                      {q.options.map((option, oi) => (
                        <label key={oi} className={`flex min-h-12 items-center gap-3 border border-transparent bg-white px-4 py-2 text-[17px] leading-snug has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 ${result ? "" : "cursor-pointer hover:border-brand-300"}`}>
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            checked={answers[qi] === oi}
                            onChange={() => setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))}
                            className="h-5 w-5 shrink-0 accent-brand-600"
                          />
                          <span className="min-w-0 break-words">{option}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {mark ? (
                    <p className={`mt-3 border-l-4 bg-white px-4 py-3 text-[16px] leading-relaxed ${mark.correct ? "border-brand-600" : "border-rose-600"}`}>
                      <span className={`font-medium ${mark.correct ? "text-brand-700" : "text-rose-700"}`}>{mark.correct ? labels.right : answers[qi] === -1 ? labels.unanswered : labels.wrong}</span>
                      {mark.explanation ? <span className="mt-1 block text-slate-700">{mark.explanation}</span> : null}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {alert}
          {result ? (
            <div className={`p-5 ${result.passed ? "bg-brand-600 text-white" : "border-l-4 border-rose-600 bg-white"}`}>
              <p role="status" className="text-[18px] font-medium leading-snug">
                <span className={`mb-1 block text-[16px] font-normal ${result.passed ? "text-white/85" : "text-slate-600"}`}>
                  {labels.scoreLabel}: {num(result.scorePercent)}%
                </span>
                {result.passed ? labels.passed : labels.notPassed}
              </p>
              {result.passed ? <p className="mt-1 text-[16px] text-white/85">{after.message}</p> : null}
              {timed ? <p className={`mt-1 text-[16px] ${result.passed ? "text-white/85" : "text-slate-600"}`}>{labels.tally.replace("{right}", num(result.right)).replace("{wrong}", num(result.wrong)).replace("{blank}", num(result.unanswered))}</p> : null}
              {result.passed ? (
                after.next ? <div className="mt-4"><NextLink next={after.next} /></div> : null
              ) : (
                <button type="button" onClick={retry} className="btn-gloss mt-4 cursor-pointer">
                  {labels.retry}
                </button>
              )}
            </div>
          ) : (
            <button type="button" onClick={submit} disabled={pending || (!timed && missing > 0)} className="btn-gloss h-[50px] cursor-pointer disabled:cursor-default disabled:opacity-60">
              {pending ? labels.pending : timed && missing > 0 ? labels.submitAnyway : labels.submit}
            </button>
          )}
        </>
      )}
    </section>
  );
}
