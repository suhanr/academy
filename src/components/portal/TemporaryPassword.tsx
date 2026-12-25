"use client";

import { useState, useTransition } from "react";

type Labels = { intro: string; ask: string; sure: string; yes: string; no: string; working: string; ready: string; tell: string; copy: string; copied: string };
type Result = { ok: true; password: string } | { ok: false; error: string };

/** Makes a new password for one student and shows it once, big enough to read out on the phone. */
export function TemporaryPassword({ action, labels, errors }: { action: () => Promise<Result>; labels: Labels; errors: Record<string, string> }) {
  const [step, setStep] = useState<"start" | "sure">("start");
  const [password, setPassword] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      setError("");
      const result = await action().catch((): Result => ({ ok: false, error: "error.generic" }));
      setStep("start");
      if (result.ok) setPassword(result.password);
      else setError(errors[result.error] ?? errors["error.generic"]);
    });

  if (password) {
    return (
      <div role="status" className="space-y-4 text-[16px] leading-[1.6]">
        <p className="font-medium">{labels.ready}</p>
        <p translate="no" className="select-all bg-slate-100 px-4 py-3 font-mono text-[22px] tracking-wide">{password}</p>
        <p className="text-slate-700">{labels.tell}</p>
        <button type="button" onClick={() => navigator.clipboard.writeText(password).then(() => setCopied(true), () => undefined)} className="btn-gloss cursor-pointer">
          {copied ? labels.copied : labels.copy}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-4 text-[16px] leading-[1.6]">
      <p className="text-slate-700">{step === "sure" ? labels.sure : labels.intro}</p>
      {step === "sure" ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={run} disabled={pending} className="btn-gloss cursor-pointer disabled:opacity-60">
            {pending ? labels.working : labels.yes}
          </button>
          <button type="button" autoFocus onClick={() => setStep("start")} disabled={pending} className="btn-ink cursor-pointer disabled:opacity-60">
            {labels.no}
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setStep("sure")} className="btn-ink cursor-pointer">
          {labels.ask}
        </button>
      )}
      {error ? (
        <p role="alert" className="border-l-4 border-red-700 bg-red-50 p-3 text-red-900">
          {error}
        </p>
      ) : null}
    </div>
  );
}
