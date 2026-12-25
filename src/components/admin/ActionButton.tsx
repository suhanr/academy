"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AdminResult } from "@/server/admin/result";

const VARIANTS = {
  default: "border-slate-300 bg-white text-slate-900 hover:bg-slate-100",
  primary: "border-brand-600 bg-brand-600 text-white hover:bg-brand-700",
  danger: "border-red-700 bg-red-700 text-white hover:bg-red-800",
} as const;

// Client component: strings arrive already translated from the server page.
// With `confirmText` the first click only asks; the action runs on the second,
// explicit "confirm" click, so money and destructive actions are never one click.
export function ActionButton({
  action,
  label,
  pendingLabel,
  errors,
  variant = "default",
  confirmText,
  confirmLabel,
  cancelLabel,
  redirectTo,
  ariaLabel,
}: {
  action: () => Promise<AdminResult>;
  label: string;
  pendingLabel: string;
  errors: Record<string, string>;
  variant?: keyof typeof VARIANTS;
  confirmText?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Navigate here after a successful action. */
  redirectTo?: string;
  /** Distinguishes identical buttons in a table (e.g. "Mark paid: Alice / Python"). */
  ariaLabel?: string;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const buttonClass = `rounded border px-3 py-1.5 text-[15px] font-medium disabled:opacity-60 ${VARIANTS[variant]}`;

  function run() {
    setError(null);
    startTransition(async () => {
      let result: AdminResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "error.generic" };
      }
      setAsking(false);
      if (!result.ok) {
        setError(errors[result.error] ?? errors["error.generic"] ?? null);
        return;
      }
      if (redirectTo) router.push(redirectTo);
    });
  }

  function onClick() {
    if (confirmText) setAsking(true);
    else run();
  }

  return (
    <div className="space-y-2">
      {asking ? (
        <div role="group" aria-label={ariaLabel ?? label} className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3">
          <p className="text-[15px]">{confirmText}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={run} disabled={pending} className={buttonClass}>
              {pending ? pendingLabel : (confirmLabel ?? label)}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => setAsking(false)}
              disabled={pending}
              className={`${VARIANTS.default} rounded border px-3 py-1.5 text-[15px] font-medium disabled:opacity-60`}
            >
              {cancelLabel}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={onClick} disabled={pending} aria-label={ariaLabel} className={buttonClass}>
          {pending ? pendingLabel : label}
        </button>
      )}
      {error ? (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-[15px] text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
