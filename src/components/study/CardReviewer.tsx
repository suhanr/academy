"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { StudyResult } from "@/server/study/actions";

type Card = { id: string; front: string; back: string };
type Labels = {
  remaining: string;
  show: string;
  again: string;
  hard: string;
  good: string;
  easy: string;
  doneTitle: string;
  doneBody: string;
  back: string;
};

// Client component: strings arrive translated from the server page. The grade buttons send
// 0 (again) .. 3 (easy) to the server, which schedules the next review (see server/study/srs.ts).
export function CardReviewer({
  cards,
  review,
  backHref,
  labels,
  errors,
}: {
  cards: Card[];
  review: (cardId: string, grade: number) => Promise<StudyResult>;
  backHref: string;
  labels: Labels;
  errors: Record<string, string>;
}) {
  const [queue, setQueue] = useState<Card[]>(cards);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const card = queue[0];

  function grade(value: 0 | 1 | 2 | 3) {
    if (!card) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await review(card.id, value);
        if (!res.ok) {
          setError(errors[res.error] ?? errors["error.generic"] ?? "");
          return;
        }
        // A missed card comes round again in this session; every other card is finished.
        setQueue((q) => (value === 0 ? [...q.slice(1), q[0]!] : q.slice(1)));
        setShown(false);
      } catch {
        setError(errors["error.generic"] ?? "");
      }
    });
  }

  if (!card) {
    return (
      <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <h2 className="text-xl font-bold text-emerald-900">{labels.doneTitle}</h2>
        <p className="text-emerald-900">{labels.doneBody}</p>
        <Link href={backHref} className="inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700">
          {labels.back}
        </Link>
      </section>
    );
  }

  const button = "min-h-11 rounded-xl border px-4 text-sm font-semibold disabled:opacity-60";
  return (
    <section className="space-y-4">
      <p className="text-sm text-slate-600" aria-live="polite">
        {labels.remaining.replace("{n}", String(queue.length))}
      </p>
      <div className="min-h-48 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <p className="whitespace-pre-wrap break-words text-xl font-semibold">{card.front}</p>
        {shown ? <p className="whitespace-pre-wrap break-words border-t border-slate-200 pt-4 text-lg text-slate-800">{card.back}</p> : null}
      </div>
      {error ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {shown ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button type="button" disabled={pending} onClick={() => grade(0)} className={`${button} border-red-300 bg-red-50 text-red-800 hover:bg-red-100`}>
            {labels.again}
          </button>
          <button type="button" disabled={pending} onClick={() => grade(1)} className={`${button} border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100`}>
            {labels.hard}
          </button>
          <button type="button" disabled={pending} onClick={() => grade(2)} className={`${button} border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100`}>
            {labels.good}
          </button>
          <button type="button" disabled={pending} onClick={() => grade(3)} className={`${button} border-brand-300 bg-brand-50 text-brand-900 hover:bg-brand-100`}>
            {labels.easy}
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setShown(true)} className="min-h-11 rounded-xl bg-brand-600 px-6 font-semibold text-white hover:bg-brand-700">
          {labels.show}
        </button>
      )}
    </section>
  );
}
