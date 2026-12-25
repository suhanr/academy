"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { ActionResult } from "@/server/auth/action-result";
import { verifyLoginAction } from "@/server/auth/actions";

type Way = { intro: string; code: string; other: string };

export function VerifyForm({
  next,
  again,
  errors,
  labels,
}: {
  next: string | null;
  again: { href: string; label: string };
  errors: Record<string, string>;
  labels: { submit: string; pending: string; app: Way; recovery: Way };
}) {
  const [way, setWay] = useState<"app" | "recovery">("app");
  const [state, submit, pending] = useActionState<ActionResult | null, FormData>((_before, form) => verifyLoginAction(form), null);
  const l = labels[way];
  const error = state && !state.ok ? state.error : null;

  // Closed: there is nothing left to type here, only a new login helps.
  if (error === "security.error.expired") {
    return (
      <div role="alert" className="space-y-5">
        <p className="text-[16px]">{errors[error]}</p>
        <Link href={again.href} className="btn-gloss w-full">
          {again.label}
        </Link>
      </div>
    );
  }

  return (
    <form action={submit} className="space-y-4">
      <p id="code-help" className="text-[16px] leading-relaxed">
        {l.intro}
      </p>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <div>
        <label htmlFor="code" className="mb-1.5 block text-[15px] font-medium">
          {l.code}
        </label>
        <input
          key={way}
          id="code"
          name="code"
          required
          autoFocus
          type="text"
          inputMode={way === "app" ? "numeric" : "text"}
          autoComplete={way === "app" ? "one-time-code" : "off"}
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={32}
          aria-describedby="code-help"
          aria-invalid={error !== null}
          className="block min-h-14 w-full border border-slate-300 bg-white px-4 text-center font-mono text-[24px] tracking-[0.15em] focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
        />
      </div>
      <div aria-live="assertive">
        {error ? <p className="border-l-4 border-red-700 bg-red-50 px-4 py-3 text-[16px] text-red-800">{errors[error] ?? errors["error.generic"]}</p> : null}
      </div>
      <button type="submit" disabled={pending} className="btn-gloss w-full cursor-pointer disabled:opacity-60">
        {pending ? labels.pending : labels.submit}
      </button>
      <button type="button" onClick={() => setWay(way === "app" ? "recovery" : "app")} className="min-h-11 w-full cursor-pointer text-[16px] font-medium text-brand-700 underline underline-offset-4">
        {l.other}
      </button>
    </form>
  );
}
