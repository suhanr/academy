"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionResult } from "@/server/auth/action-result";

// This is a client component, so it must not import src/lib/i18n (which pulls in next/headers).
// The server page passes in every string it may need, already translated.
export function AuthForm({
  action,
  submitLabel,
  pendingLabel,
  errors,
  successMessage,
  children,
}: {
  action: (form: FormData) => Promise<ActionResult>;
  submitLabel: string;
  pendingLabel: string;
  /** Translated messages keyed by message key. */
  errors: Record<string, string>;
  successMessage?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(
    (_prev, form) => action(form),
    null,
  );

  return (
    <form action={formAction} className="space-y-4">
      {children}
      {state && !state.ok ? (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {errors[state.error] ?? errors["error.generic"]}
        </p>
      ) : null}
      {state?.ok && successMessage ? (
        <p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          {successMessage}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full cursor-pointer rounded-xl bg-indigo-600 px-4 font-semibold text-white shadow-md shadow-indigo-600/25 transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}
