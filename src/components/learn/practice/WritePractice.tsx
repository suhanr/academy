"use client";

import { useId, useState } from "react";
import { formatNumber } from "@/lib/format";
import type { PublicPractice } from "@/lib/practice";
import { Passed, TryRow, useTry, type PracticeProps } from "./shared";

type View = Extract<PublicPractice, { kind: "WRITE" }>;

/** Write something, check it against the list, then compare with a finished example. */
export function WritePractice({ practice, submit, words, after, errors, lang }: PracticeProps<View>) {
  const { task, checklist, minChars } = practice.view;
  const before = practice.last && !Array.isArray(practice.last.answer) ? practice.last.answer : null;
  const [text, setText] = useState(before?.text ?? "");
  const [ticks, setTicks] = useState<number[]>(before?.checked ?? []);
  const [missing, setMissing] = useState("");
  const uid = useId();
  const { outcome, error, pending, send, clear } = useTry(submit, errors, practice.last?.result.passed ? { ...practice.last.result, completed: false } : null);
  // Counted the way the server counts.
  const count = [...text.trim()].length;
  const short = Math.max(0, minChars - count);
  const num = (n: number) => formatNumber(n, lang);

  const changed = () => {
    clear();
    setMissing("");
  };
  const handIn = () => {
    if (short > 0) return setMissing(words.short.replace("{n}", num(short)));
    if (ticks.length < checklist.length) return setMissing(words.untick);
    setMissing("");
    send({ text, checked: ticks });
  };

  if (outcome?.passed) {
    return (
      <div>
        <p className="mt-4 max-w-[44rem] whitespace-pre-line text-[17px] leading-relaxed text-slate-800">{task}</p>
        <Passed title={outcome.sample ? words.written : words.right} after={after} again={words.edit} onAgain={changed} />
        <div className={`mt-4 grid gap-4 ${outcome.sample ? "dt:grid-cols-2" : ""}`}>
          <section className="bg-white p-5">
            <h3 className="label text-slate-600">{words.yours}</h3>
            <p className="mt-3 whitespace-pre-line break-words text-[17px] leading-relaxed">{text.trim()}</p>
          </section>
          {outcome.sample ? (
            <section className="bg-ink p-5 text-white transition duration-500 starting:translate-y-3 starting:opacity-0">
              <h3 className="label text-sky">{words.sample}</h3>
              <p className="mt-3 whitespace-pre-line break-words text-[17px] leading-relaxed">{outcome.sample}</p>
            </section>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="mt-4 max-w-[44rem] whitespace-pre-line text-[17px] leading-relaxed text-slate-800">{task}</p>
      <label htmlFor={`${uid}-text`} className="mt-6 block text-[16px] font-medium">
        {words.write}
      </label>
      <textarea
        id={`${uid}-text`}
        value={text}
        maxLength={10_000}
        rows={7}
        aria-describedby={`${uid}-count`}
        onChange={(e) => {
          setText(e.target.value);
          changed();
        }}
        className="mt-2 block w-full border border-slate-300 bg-white p-4 text-[17px] leading-relaxed outline-none focus:border-brand-600"
      />
      <p id={`${uid}-count`} className={`mt-2 text-[15px] ${short > 0 ? "text-slate-600" : "text-brand-700"}`}>
        {short > 0 ? words.count.replace("{n}", num(count)).replace("{min}", num(minChars)) : words.enough.replace("{n}", num(count))}
      </p>
      <fieldset className="mt-6">
        <legend className="text-[17px] font-medium">{words.checklist}</legend>
        <div className="mt-3 space-y-2">
          {checklist.map((c, i) => (
            <label key={i} className="flex min-h-12 cursor-pointer items-center gap-3 bg-white px-4 py-2 text-[16px] leading-snug has-[:checked]:bg-brand-50">
              <input
                type="checkbox"
                checked={ticks.includes(i)}
                onChange={(e) => {
                  setTicks((all) => (e.target.checked ? [...all, i] : all.filter((x) => x !== i)));
                  changed();
                }}
                className="h-5 w-5 shrink-0 accent-brand-600"
              />
              <span className="min-w-0 break-words">{c}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <TryRow
        button={
          <button type="button" onClick={handIn} disabled={pending} className="btn-gloss h-[50px] shrink-0 cursor-pointer disabled:opacity-60">
            {words.submit}
          </button>
        }
        tone={error || missing || outcome ? "bad" : "plain"}
        message={error || missing || (outcome ? words.untick : "")}
        hint={error || missing ? undefined : outcome?.hint}
      />
    </div>
  );
}
