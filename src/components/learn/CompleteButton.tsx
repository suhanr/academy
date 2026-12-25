"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { LearnResult } from "@/server/learning/actions";

// Generic "run a learner action, then refresh" button (finish a lesson, book a seat, cancel a seat).
export function LearnActionButton({
  action,
  label,
  pendingLabel,
  errors,
  variant = "primary",
}: {
  action: () => Promise<LearnResult>;
  label: string;
  pendingLabel: string;
  errors: Record<string, string>;
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await action();
        if (res.ok) router.refresh();
        else setError(errors[res.error] ?? errors["error.generic"] ?? "");
      } catch {
        setError(errors["error.generic"] ?? "");
      }
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={`cursor-pointer disabled:opacity-60 ${variant === "primary" ? "btn-gloss" : "inline-flex min-h-11 items-center border border-slate-300 bg-white px-4 font-medium text-slate-800 hover:border-brand-600 hover:text-brand-700"}`}
      >
        {pending ? pendingLabel : label}
      </button>
      {error ? (
        <p role="alert" className="border-l-4 border-rose-600 bg-white px-3 py-2 text-[15px] text-rose-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
