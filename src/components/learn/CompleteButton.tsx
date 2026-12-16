"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { LearnResult } from "@/server/learning/actions";

// Generic "run a learner action, then refresh" button (mark complete, book a seat, cancel a seat).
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

  const style =
    variant === "primary"
      ? "bg-indigo-600 text-white hover:bg-indigo-700"
      : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50";
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={`rounded-lg px-4 py-2 font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:opacity-60 ${style}`}
      >
        {pending ? pendingLabel : label}
      </button>
      {error ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
