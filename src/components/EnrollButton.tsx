"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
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
  coupon,
  classroomHref,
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
  coupon?: { ask: string; label: string };
  /** Where a visitor goes who is in the course at once (free, or paid in full by a coupon). */
  classroomHref: string;
}) {
  const router = useRouter();
  const id = useId();
  const [result, setResult] = useState<EnrollResult | null>(null);
  const [code, setCode] = useState("");
  const [pending, startTransition] = useTransition();

  function enroll() {
    setResult(null);
    startTransition(async () => {
      let next: EnrollResult;
      try {
        next = await action(code.trim() || undefined);
      } catch {
        next = { ok: false, error: "error.generic" };
      }
      if (next.ok && next.status === "ENROLLED") router.push(classroomHref);
      startTransition(() => setResult(next));
    });
  }

  return (
    <div className="w-full space-y-3">
      <button type="button" onClick={enroll} disabled={pending} aria-describedby={result && !result.ok ? id : undefined} className="btn-light h-[54px] w-full cursor-pointer disabled:cursor-wait disabled:opacity-70">
        {pending ? pendingLabel : label}
        {pending ? null : <Icon name="arrowRight" className="h-4 w-4" />}
      </button>
      {result && !result.ok ? (
        <p id={id} role="alert" className="flex gap-3 bg-white p-4 text-[16px] leading-snug text-red-800">
          <Icon name="close" className="mt-0.5 h-5 w-5" />
          {errors[result.error] ?? errors["error.generic"]}
        </p>
      ) : null}
      {result?.ok ? (
        <p role="status" className="flex gap-3 bg-white p-4 text-[16px] leading-snug text-slate-950">
          <Icon name="check" className="mt-0.5 h-5 w-5 text-brand-600" />
          {result.status === "ENROLLED" ? enrolledMessage : pendingPaymentMessage}
        </p>
      ) : null}
      {coupon ? (
        <details className="acc" open={result?.ok === false && result.error === "enroll.error.coupon" ? true : undefined}>
          <summary className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-white/85 hover:text-white">
            <Icon name="plus" className="plus h-4 w-4 transition-transform" />
            {coupon.ask}
          </summary>
          <label className="block pb-1 pt-2">
            <span className="block text-[15px] text-white/75">{coupon.label}</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !pending) enroll();
              }}
              maxLength={40}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="mt-1 h-12 w-full border-b border-white/60 bg-transparent px-0 text-[18px] uppercase tracking-wide text-white outline-none focus:border-white focus:shadow-[0_1px_0_#fff]"
            />
          </label>
        </details>
      ) : null}
    </div>
  );
}
