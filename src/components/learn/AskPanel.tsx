"use client";

import { useEffect, useId, useState, useTransition, type FormEvent } from "react";
import { formatDuration } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { getPlayerTime } from "@/lib/player-clock";
import type { StudyResult } from "@/server/study/actions";

type Labels = { titleAt: string; title: string; intro: string; withPlace: string; label: string; placeholder: string; send: string; sent: string; pending: string };

/** Asks the trainer something, with the place where the video is right now. */
export function AskPanel({ ask, maxLength, labels, errors, lang }: { ask: (body: string, positionSec: number | null) => Promise<StudyResult>; maxLength: number; labels: Labels; errors: Record<string, string>; lang: Lang }) {
  const uid = useId();
  const [body, setBody] = useState("");
  const [place, setPlace] = useState<number | null>(null);
  const [withPlace, setWithPlace] = useState(true);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const writing = body !== "";

  // Follows the video until the student starts to write: the question is about that moment.
  useEffect(() => {
    if (writing) return;
    const timer = setInterval(() => setPlace(getPlayerTime() || null), 1000);
    return () => clearInterval(timer);
  }, [writing]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    setResult(null);
    start(async () => {
      let res: StudyResult;
      try {
        res = await ask(body, withPlace ? place : null);
      } catch {
        res = { ok: false, error: "error.generic" };
      }
      setResult({ ok: res.ok, text: res.ok ? labels.sent : (errors[res.error] ?? errors["error.generic"] ?? "") });
      if (res.ok) setBody("");
    });
  };
  const time = place === null ? "" : formatDuration(place, lang);

  return (
    <form onSubmit={send}>
      <h2 className="font-sans text-[20px] font-medium leading-snug">{place === null ? labels.title : labels.titleAt.replace("{time}", time)}</h2>
      <p className="mt-2 text-[17px] text-[#3f4654]">{labels.intro}</p>
      <label htmlFor={`${uid}-q`} className="sr-only">
        {labels.label}
      </label>
      <textarea
        id={`${uid}-q`}
        value={body}
        required
        maxLength={maxLength}
        rows={4}
        placeholder={labels.placeholder}
        onChange={(e) => {
          setBody(e.target.value);
          setResult(null);
        }}
        className="mt-4 block w-full border border-slate-300 bg-white p-4 text-[17px] leading-relaxed outline-none focus:border-brand-600"
      />
      {place === null ? null : (
        <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-[16px]">
          <input type="checkbox" checked={withPlace} onChange={(e) => setWithPlace(e.target.checked)} className="h-5 w-5 shrink-0 accent-brand-600" />
          {labels.withPlace.replace("{time}", time)}
        </label>
      )}
      <div className="mt-4 flex flex-col gap-4 tb:flex-row tb:items-center">
        <button type="submit" disabled={pending || body.trim() === ""} className="btn-gloss h-[50px] shrink-0 cursor-pointer disabled:cursor-default disabled:opacity-60">
          {pending ? labels.pending : labels.send}
        </button>
        <p aria-live="polite" className={`text-[16px] font-medium ${result?.ok ? "text-brand-700" : "text-rose-700"}`}>
          {result?.text}
        </p>
      </div>
    </form>
  );
}
