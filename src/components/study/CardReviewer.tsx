"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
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
  lang,
}: {
  cards: Card[];
  review: (cardId: string, grade: number) => Promise<StudyResult>;
  backHref: string;
  labels: Labels;
  errors: Record<string, string>;
  lang: Lang;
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
      <section className="bg-brand-600 p-6 text-white tb:p-10">
        <Icon name="check" className="h-7 w-7" />
        <h2 className="mt-4 text-[26px] font-medium leading-snug">{labels.doneTitle}</h2>
        <p className="mt-2 max-w-[36rem] text-[17px] text-white/90">{labels.doneBody}</p>
        <Link href={backHref} className="btn-light mt-6">
          {labels.back}
          <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
      </section>
    );
  }

  const grades = [labels.again, labels.hard, labels.good, labels.easy];
  return (
    <section>
      <p className="text-[16px] text-white/70" aria-live="polite">
        {labels.remaining.replace("{n}", formatNumber(queue.length, lang))}
      </p>
      <div className="mt-3 flex min-h-64 flex-col justify-center bg-white p-6 text-slate-950 tb:min-h-80 tb:p-12">
        <p className="whitespace-pre-wrap break-words text-[24px] font-medium leading-snug tb:text-[30px]">{card.front}</p>
        <div aria-live="polite">
          {shown ? <p className="mt-6 whitespace-pre-wrap break-words border-t border-slate-200 pt-6 text-[19px] leading-relaxed text-slate-800 transition duration-300 starting:translate-y-2 starting:opacity-0">{card.back}</p> : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-3 border-l-4 border-rose-600 bg-white px-4 py-3 text-[16px] text-rose-800">
          {error}
        </p>
      ) : null}
      <div className="mt-3">
        {shown ? (
          <div className="grid grid-cols-2 gap-2 tb:grid-cols-4">
            {grades.map((label, value) => (
              <button key={label} type="button" disabled={pending} onClick={() => grade(value as 0 | 1 | 2 | 3)} className={`h-[52px] cursor-pointer ${value === 2 ? "btn-gloss" : "btn-ghost"} disabled:opacity-60`}>
                {label}
              </button>
            ))}
          </div>
        ) : (
          <button type="button" onClick={() => setShown(true)} className="btn-gloss h-[52px] w-full cursor-pointer tb:w-auto">
            {labels.show}
          </button>
        )}
      </div>
    </section>
  );
}
