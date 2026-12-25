"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import type { Lang } from "@/lib/i18n";
import type { PracticeAnswer } from "@/lib/practice";
import type { LearnResult } from "@/server/learning/actions";
import type { PracticeOutcome, StudentPractice } from "@/server/learning/practice";
import type { PracticeWords } from "./words";

export type PracticeProps<V> = {
  practice: Omit<StudentPractice, "view"> & { view: V };
  submit: (answer: PracticeAnswer) => Promise<LearnResult<{ result: PracticeOutcome }>>;
  words: PracticeWords;
  /** What to say once it is right, and the way to the next lesson when it is open. */
  after: AfterPass;
  errors: Record<string, string>;
  lang: Lang;
};
export type AfterPass = { message: string; next: { href: string; label: string } | null };

/** Sends a try to the server; `outcome` is what came back for the answer now on the screen. */
export function useTry(submit: PracticeProps<unknown>["submit"], errors: Record<string, string>, first: PracticeOutcome | null) {
  const [outcome, setOutcome] = useState(first);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const send = (answer: PracticeAnswer) => {
    setError("");
    start(async () => {
      try {
        const res = await submit(answer);
        if (res.ok) setOutcome(res.result);
        else setError(errors[res.error] ?? errors["error.generic"] ?? "");
      } catch {
        setError(errors["error.generic"] ?? "");
      }
    });
  };
  const clear = () => {
    setOutcome(null);
    setError("");
  };
  return { outcome, error, pending, send, clear };
}

/** The button row of every practice, with the result beside it. */
export function TryRow({ button, tone, message, hint }: { button: ReactNode; tone: "ok" | "bad" | "plain"; message: string; hint?: string }) {
  return (
    <div className="mt-6 flex flex-col gap-4 tb:flex-row tb:items-center">
      {button}
      <div aria-live="polite" className={`min-w-0 text-[16px] leading-relaxed ${tone === "ok" ? "text-brand-700" : tone === "bad" ? "text-rose-700" : "text-slate-600"}`}>
        {message ? <p className="font-medium">{message}</p> : null}
        {hint ? <p className="text-slate-800">{hint}</p> : null}
      </div>
    </div>
  );
}

export function NextLink({ next }: { next: { href: string; label: string } }) {
  return (
    <Link href={next.href} prefetch={false} className="btn-light">
      {next.label}
      <Icon name="arrowRight" className="h-4 w-4" />
    </Link>
  );
}

/** Calm good news: what is right, what comes next, and the chance to do it once more. */
export function Passed({ title, after, again, onAgain }: { title: string; after: AfterPass; again: string; onAgain: () => void }) {
  return (
    <div className="mt-6 bg-brand-600 p-5 text-white transition-opacity duration-500 starting:opacity-0">
      <div aria-live="polite" className="flex items-start gap-3">
        <Icon name="check" className="mt-1 h-5 w-5" />
        <div>
          <p className="text-[18px] font-medium leading-snug">{title}</p>
          <p className="mt-1 text-[16px] text-white/85">{after.message}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {after.next ? <NextLink next={after.next} /> : null}
        <button type="button" onClick={onAgain} className="btn-ghost cursor-pointer">
          {again}
        </button>
      </div>
    </div>
  );
}
