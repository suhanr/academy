"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { FormNotice } from "@/components/FormNotice";
import { Icon } from "@/components/ui/Icon";
import type { ActionResult } from "@/server/auth/action-result";

// This is a client component, so it must not import src/lib/i18n (which pulls in next/headers).
// The server page passes in every string it may need, already translated.
export function AuthForm({
  action,
  submitLabel,
  pendingLabel,
  errors,
  successTitle,
  successMessage,
  again = false,
  children,
}: {
  action: (form: FormData) => Promise<ActionResult>;
  submitLabel: string;
  pendingLabel: string;
  /** Translated messages keyed by message key. */
  errors: Record<string, string>;
  successTitle?: string;
  /** Said in place of the form once the action is done (an action that leads elsewhere needs none). */
  successMessage?: string;
  /** Keeps the form, emptied, under the success message: the same thing can be sent more than once. */
  again?: boolean;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>((_prev, form) => action(form), null);
  const notice = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
    if (state) notice.current?.focus();
  }, [state]);

  // React empties the fields after a form action; sent this way, what was typed stays for a second try.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startTransition(() => formAction(form));
  };

  const done =
    state?.ok && successMessage ? (
      <FormNotice ref={notice} tone="done" title={successTitle}>
        {successMessage}
      </FormNotice>
    ) : null;
  if (done && !again) return done;
  return (
    <form ref={formRef} action={formAction} onSubmit={submit} className="space-y-6">
      {done}
      {state && !state.ok ? (
        <FormNotice ref={notice} tone="error">
          {errors[state.error] ?? errors["error.generic"]}
        </FormNotice>
      ) : null}
      {children}
      <button
        type="submit"
        disabled={pending}
        className="flex h-[56px] w-full cursor-pointer items-center justify-between bg-brand-600 px-5 text-[17px] font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? pendingLabel : submitLabel}
        <Icon name="arrowRight" className="h-5 w-5" />
      </button>
    </form>
  );
}
