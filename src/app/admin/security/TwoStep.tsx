"use client";

import { useState, useTransition } from "react";
import { AdminForm } from "@/components/admin/AdminForm";
import { Icon } from "@/components/ui/Icon";
import { cancelPairingAction, confirmPairingAction, renewCodesAction, startPairingAction, turnOffTwoStepAction, type SecurityResult } from "@/server/security/actions";
import { Field } from "./Field";

export type TwoStepView =
  | { state: "off" }
  | { state: "pairing"; secret: string; uri: string; qr: { size: number; path: string } }
  | { state: "on"; since: string; codesLeft: string; low: boolean };

export type TwoStepLabels = Record<"offTitle" | "offText" | "start" | "step1" | "step2" | "qr" | "manual" | "openApp" | "step3" | "confirm" | "cancel" | "on" | "codesLow" | "codesTitle" | "codesText" | "copy" | "copied" | "saved" | "newCodes" | "newCodesText" | "turnOff" | "turnOffText" | "password" | "code" | "appCode" | "working", string>;

/** Pairing, recovery codes and turning off. New recovery codes live in this component's state only. */
export function TwoStep({ view, email, numbers, labels: l, errors }: { view: TwoStepView; email: string; numbers: string[]; labels: TwoStepLabels; errors: Record<string, string> }) {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [cancelling, startCancel] = useTransition();
  const keepCodes = (action: (form: FormData) => Promise<SecurityResult>) => async (form: FormData) => {
    const result = await action(form);
    if (result.ok && result.codes) setCodes(result.codes);
    return result;
  };
  const form = { pendingLabel: l.working, errors };

  if (codes) return <RecoveryCodes codes={codes} labels={l} onDone={() => setCodes(null)} />;

  if (view.state === "off") {
    return (
      <div className="bg-ink p-5 text-white tb:p-8">
        <p className="jost flex items-start gap-3 text-[26px] tb:text-[32px]">
          <Icon name="lock" className="mt-1 h-7 w-7 shrink-0 text-amber-400" />
          {l.offTitle}
        </p>
        <p className="mb-6 mt-3 max-w-[60ch] text-[16px] leading-relaxed text-white/80">{l.offText}</p>
        <AdminForm action={startPairingAction} submitLabel={l.start} {...form}>
          {null}
        </AdminForm>
      </div>
    );
  }

  if (view.state === "pairing") {
    return (
      <ol className="space-y-6 text-[16px]">
        <Step n={numbers[0]}>{l.step1}</Step>
        <Step n={numbers[1]}>
          <p>{l.step2}</p>
          <svg viewBox={`0 0 ${view.qr.size} ${view.qr.size}`} role="img" aria-label={l.qr} shapeRendering="crispEdges" className="mt-3 h-56 w-56 border border-slate-200 bg-white">
            <path d={view.qr.path} fill="#000" />
          </svg>
          <a href={view.uri} className="mt-2 inline-flex min-h-11 items-center font-medium text-brand-700 underline underline-offset-4 dt:hidden">
            {l.openApp}
          </a>
          <p className="mt-2 text-[15px] text-slate-600">{l.manual}</p>
          <p className="mt-1 break-words font-mono text-[17px]" translate="no">
            {view.secret.match(/.{1,4}/g)?.join(" ")}
          </p>
        </Step>
        <Step n={numbers[2]}>
          <p className="mb-3">{l.step3}</p>
          <AdminForm action={keepCodes(confirmPairingAction)} submitLabel={l.confirm} className="max-w-sm space-y-4" {...form}>
            <Field id="pair-code" name="code" label={l.appCode} inputMode="numeric" autoComplete="one-time-code" maxLength={12} className="font-mono tracking-[0.2em]" />
          </AdminForm>
          <button type="button" disabled={cancelling} onClick={() => startCancel(async () => void (await cancelPairingAction()))} className="mt-2 min-h-11 cursor-pointer pr-4 text-[15px] font-medium text-slate-700 underline underline-offset-4 disabled:opacity-60">
            {l.cancel}
          </button>
        </Step>
      </ol>
    );
  }

  const proof = (id: string) => (
    <>
      <input type="text" autoComplete="username" defaultValue={email} hidden readOnly />
      <Field id={`${id}-password`} name="password" type="password" label={l.password} autoComplete="current-password" maxLength={1024} />
      <Field id={`${id}-code`} name="code" label={l.code} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} maxLength={64} className="font-mono" />
    </>
  );
  return (
    <div className="text-[16px]">
      <p className="flex items-center gap-2 font-medium">
        <Icon name="shield" className="h-5 w-5 text-emerald-700" />
        {l.on}
      </p>
      <p className="mt-1 text-slate-700">
        {view.since} {view.codesLeft}
      </p>
      {view.low ? <p className="mt-3 border-l-4 border-amber-500 bg-amber-50 px-4 py-3">{l.codesLow}</p> : null}
      <div className="mt-4 border-b border-slate-200">
        <More title={l.newCodes}>
          <p className="mb-4 text-slate-700">{l.newCodesText}</p>
          <AdminForm action={keepCodes(renewCodesAction)} submitLabel={l.newCodes} className="max-w-sm space-y-4" {...form}>
            {proof("renew")}
          </AdminForm>
        </More>
        <More title={l.turnOff}>
          <p className="mb-4 text-slate-700">{l.turnOffText}</p>
          <AdminForm action={turnOffTwoStepAction} submitLabel={l.turnOff} className="max-w-sm space-y-4" {...form}>
            {proof("off")}
          </AdminForm>
        </More>
      </div>
    </div>
  );
}

function Step({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
      <span aria-hidden="true" className="grid h-8 w-8 place-items-center bg-ink text-[16px] text-white">
        {n}
      </span>
      <div className="min-w-0 pt-0.5">{children}</div>
    </li>
  );
}

function RecoveryCodes({ codes, labels: l, onDone }: { codes: string[]; labels: TwoStepLabels; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="border-2 border-ink p-5 tb:p-6">
      <p className="jost text-[24px] tb:text-[28px]">{l.codesTitle}</p>
      <p className="mt-2 max-w-[60ch] text-[16px] text-slate-700">{l.codesText}</p>
      <ul className="my-5 grid max-w-md gap-x-6 gap-y-2 font-mono text-[17px] min-[480px]:grid-cols-2" translate="no">
        {codes.map((code) => (
          <li key={code} className="border-b border-slate-200 py-1.5">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onDone} className="btn-gloss cursor-pointer">
          {l.saved}
        </button>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(codes.join("\n")).then(() => setCopied(true), () => undefined)}
          className="btn-ink cursor-pointer"
        >
          {copied ? l.copied : l.copy}
        </button>
      </div>
    </div>
  );
}

/** A folded part: rarely needed, so out of the way. */
export function More({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-slate-200">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[16px] font-medium hover:text-brand-700 [&::-webkit-details-marker]:hidden">
        {title}
        <Icon name="chevronDown" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="pb-6 pt-2">{children}</div>
    </details>
  );
}
