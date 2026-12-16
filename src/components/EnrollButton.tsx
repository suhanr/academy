"use client";

import { useState, useTransition } from "react";
import type { EnrollResult } from "@/server/enrollment/actions";

// Client component: it must not import src/lib/i18n (which pulls in next/headers).
// The server page passes in every string it may need, already translated.
export function EnrollButton({
  action,
  label,
  pendingLabel,
  enrolledMessage,
  pendingPaymentMessage,
  errors,
}: {
  action: () => Promise<EnrollResult>;
  label: string;
  pendingLabel: string;
  enrolledMessage: string;
  pendingPaymentMessage: string;
  /** Translated messages keyed by message key. */
  errors: Record<string, string>;
}) {
  const [result, setResult] = useState<EnrollResult | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    setResult(null);
    startTransition(async () => {
      try {
        setResult(await action());
      } catch {
        setResult({ ok: false, error: "error.generic" });
      }
    });
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="min-h-12 w-full cursor-pointer rounded-xl bg-indigo-600 px-5 font-semibold text-white shadow-md shadow-indigo-600/25 transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? pendingLabel : label}
      </button>
      {result && !result.ok ? (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {errors[result.error] ?? errors["error.generic"]}
        </p>
      ) : null}
      {result?.ok ? (
        <p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          {result.status === "ENROLLED" ? enrolledMessage : pendingPaymentMessage}
        </p>
      ) : null}
    </div>
  );
}
