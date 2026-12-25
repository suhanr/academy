"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { AdminCreateResult, AdminResult } from "@/server/admin/result";

type Result = AdminResult | AdminCreateResult;

// Client component: it must not import src/lib/i18n (which pulls in next/headers).
// The server page passes in every string it may need, already translated.
// Unlike a React `<form action>`, this keeps what the trainer typed when the
// server answers with an error (React would reset the form), and only clears it
// on success when `resetOnSuccess` is set.
export function AdminForm({
  action,
  submitLabel,
  pendingLabel,
  errors,
  successMessage,
  resetOnSuccess = false,
  redirectBase,
  sticky = false,
  className = "space-y-4",
  children,
}: {
  action: (form: FormData) => Promise<Result>;
  submitLabel: string;
  pendingLabel: string;
  /** Translated messages keyed by message key. */
  errors: Record<string, string>;
  successMessage?: string;
  resetOnSuccess?: boolean;
  /** With a create action: navigate to `${redirectBase}/${newId}` on success. */
  redirectBase?: string;
  /** Keeps the save button in a floating bar at the bottom of the screen (for long forms). */
  sticky?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<Result | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState(null);
    startTransition(async () => {
      let result: Result;
      try {
        result = await action(data);
      } catch {
        result = { ok: false, error: "error.generic" };
      }
      setState(result);
      if (!result.ok) return;
      if (resetOnSuccess) form.reset();
      if (redirectBase && "id" in result) router.push(`${redirectBase}/${encodeURIComponent(result.id)}`);
    });
  }

  const messages = (
    <>
      {state && !state.ok ? (
        <p role="alert" className="rounded-sm border border-red-300 bg-red-50 px-3 py-2 text-[15px] text-red-800">
          {errors[state.error] ?? errors["error.generic"]}
        </p>
      ) : null}
      {state?.ok && successMessage ? (
        <p role="status" className="rounded-sm border border-green-300 bg-green-50 px-3 py-2 text-[15px] text-green-800">
          {successMessage}
        </p>
      ) : null}
    </>
  );
  const button = (
    <button type="submit" disabled={pending} className="btn-gloss !min-h-11 !px-5 disabled:opacity-60">
      {pending ? pendingLabel : submitLabel}
    </button>
  );

  return (
    <form onSubmit={onSubmit} className={className}>
      {children}
      {sticky ? (
        <div className="glass sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-md px-4 py-3 shadow-lift">
          <div className="min-w-0 flex-1">{messages}</div>
          {button}
        </div>
      ) : (
        <>
          {messages}
          {button}
        </>
      )}
    </form>
  );
}
