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
  couponLabel,
}: {
  /** Receives the coupon code the buyer typed, if any. */
  action: (couponCode?: string) => Promise<EnrollResult>;
  label: string;
  pendingLabel: string;
  enrolledMessage: string;
  pendingPaymentMessage: string;
  /** Translated messages keyed by message key. */
  errors: Record<string, string>;
  /** Shows an optional coupon field (paid courses). */
  couponLabel?: string;
}) {
  const [result, setResult] = useState<EnrollResult | null>(null);
  const [coupon, setCoupon] = useState("");
  const [pending, startTransition] = useTransition();

  function onClick() {
    setResult(null);
    startTransition(async () => {
      try {
        setResult(await action(coupon.trim() || undefined));
      } catch {
        setResult({ ok: false, error: "error.generic" });
      }
    });
  }

  return (
    <div className="space-y-3">
      {couponLabel ? (
        <label className="block">
          <span className="mono text-slate-500">{couponLabel}</span>
          <input
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            className="mt-1 h-11 w-full rounded-sm border border-slate-300 bg-white px-3 font-mono uppercase tracking-wide focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
          />
        </label>
      ) : null}
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="min-h-12 w-full cursor-pointer rounded-sm bg-brand-600 px-5 font-semibold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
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
