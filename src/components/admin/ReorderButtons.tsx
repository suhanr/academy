"use client";

import { useState, useTransition } from "react";
import type { AdminResult } from "@/server/admin/result";

// Moves one item up or down by sending the FULL ordered id list to the server,
// which verifies it lists every current id exactly once.
export function ReorderButtons({
  ids,
  index,
  action,
  itemName,
  upLabel,
  downLabel,
  errors,
}: {
  ids: string[];
  index: number;
  action: (orderedIds: string[]) => Promise<AdminResult>;
  itemName: string;
  upLabel: string;
  downLabel: string;
  errors: Record<string, string>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function move(delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    setError(null);
    startTransition(async () => {
      let result: AdminResult;
      try {
        result = await action(next);
      } catch {
        result = { ok: false, error: "error.generic" };
      }
      if (!result.ok) setError(errors[result.error] ?? errors["error.generic"] ?? null);
    });
  }

  const buttonClass =
    "rounded border border-slate-300 px-2 py-1 text-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <button
        type="button"
        onClick={() => move(-1)}
        disabled={pending || index === 0}
        aria-label={`${upLabel}: ${itemName}`}
        title={upLabel}
        className={buttonClass}
      >
        <span aria-hidden="true">↑</span>
      </button>
      <button
        type="button"
        onClick={() => move(1)}
        disabled={pending || index === ids.length - 1}
        aria-label={`${downLabel}: ${itemName}`}
        title={downLabel}
        className={buttonClass}
      >
        <span aria-hidden="true">↓</span>
      </button>
      {error ? (
        <span role="alert" className="text-sm text-red-800">
          {error}
        </span>
      ) : null}
    </span>
  );
}
