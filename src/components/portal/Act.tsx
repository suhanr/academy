"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";

const Say = createContext<(text: string) => void>(() => undefined);
/** Tells the result of an action; the text outlives the row or form that said it. */
export const useSay = () => useContext(Say);

/** Shows and reads out short results ("the course is open now") at the bottom of the screen. */
export function Announcer({ children }: { children: ReactNode }) {
  const [text, setText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((next: string) => {
    clearTimeout(timer.current);
    setText(next);
    timer.current = setTimeout(() => setText(""), 6000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Say.Provider value={say}>
      {children}
      <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-4 bottom-6 z-50 mx-auto w-fit max-w-md bg-ink px-5 py-3.5 text-[16px] font-medium leading-snug text-white shadow-lift ring-1 ring-white/20 transition-opacity duration-300 ${text ? "" : "opacity-0"}`}>
        {text}
      </div>
    </Say.Provider>
  );
}

type Result = { ok: true } | { ok: false; error: string };

/**
 * One button, one server action: runs, says the result, refreshes the page. With `confirm` the
 * first press only asks, for what cannot be taken back.
 */
export function ActButton({ action, label, ariaLabel, pendingLabel, done, errors, className, confirm }: { action: () => Promise<Result>; confirm?: { yes: string; no: string }; label: string; ariaLabel?: string; pendingLabel: string; done: string; errors: Record<string, string>; className: string }) {
  const router = useRouter();
  const say = useSay();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();

  function run() {
    setError(null);
    setAsking(false);
    startTransition(async () => {
      const result = await action().catch((): Result => ({ ok: false, error: "error.generic" }));
      if (!result.ok) return setError(errors[result.error] ?? errors["error.generic"] ?? "");
      say(done);
      router.refresh();
    });
  }

  return (
    <>
      {asking && confirm ? (
        <span role="group" aria-label={ariaLabel ?? label} className="flex flex-wrap gap-2">
          {/* "No" stands where the first press was, so a double press changes nothing. */}
          <button type="button" autoFocus onClick={() => setAsking(false)} className={`${className} cursor-pointer`}>{confirm.no}</button>
          <button type="button" onClick={run} className="min-h-11 cursor-pointer bg-red-700 px-4 text-[16px] font-medium text-white hover:bg-red-800">{confirm.yes}</button>
        </span>
      ) : (
        <button type="button" onClick={confirm ? () => setAsking(true) : run} disabled={pending} aria-label={ariaLabel} className={`${className} cursor-pointer disabled:cursor-default disabled:opacity-60`}>
          {pending ? pendingLabel : label}
        </button>
      )}
      {error ? (
        <p role="alert" className="basis-full border-l-4 border-red-700 bg-red-50 px-3 py-2 text-[15px] text-red-900">
          {error}
        </p>
      ) : null}
    </>
  );
}
