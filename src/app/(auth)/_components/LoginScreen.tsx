"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type FormEvent, type MouseEvent } from "react";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { FormField } from "@/components/FormField";
import { FormNotice } from "@/components/FormNotice";
import { Icon } from "@/components/ui/Icon";
import type { ActionResult } from "@/server/auth/action-result";

type Action = (form: FormData) => Promise<ActionResult>;
export type LoginText = {
  tabs: string;
  login: { title: string; pageTitle: string; tab: string; submit: string };
  register: { title: string; pageTitle: string; tab: string; submit: string; sentTitle: string; sent: string; nameHint: string; passwordHint: string };
  name: string;
  email: string;
  password: string;
  show: string;
  hide: string;
  wait: string;
  forgot: string;
  safety: string;
  errors: Record<string, string>;
};

/**
 * Login and new account on one screen. The two tabs are links to the two pages; pressing one only
 * changes the address, so the background keeps moving and what was typed stays.
 */
export function LoginScreen({ admit, next, notice, loginAction, registerAction, text }: { /** On the live site nobody opens an account here: that happens with the admission. */ admit: { ask: string; label: string } | null; next: string | null; notice: string | null; loginAction: Action; registerAction: Action; text: LoginText }) {
  const isNew = usePathname() === "/register";
  const [kept, setKept] = useState({ name: "", email: "" });
  const query = next ? `?next=${encodeURIComponent(next)}` : "";
  const page = isNew ? text.register : text.login;

  // The browser tab follows the tab on the page (the address alone does not reload the metadata).
  useEffect(() => {
    document.title = page.pageTitle;
  }, [page.pageTitle]);

  const change = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    window.history.pushState(null, "", e.currentTarget.href);
  };
  const keep = (e: FormEvent<HTMLDivElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === "name" || name === "email") setKept((k) => ({ ...k, [name]: value }));
  };

  return (
    <AuthShell title={page.title}>
      {admit ? null : <nav aria-label={text.tabs} className="grid grid-cols-2 bg-paper p-1">
        {(["login", "register"] as const).map((k) => {
          const here = (k === "register") === isNew;
          return (
            <Link
              key={k}
              href={`/${k}${query}`}
              onClick={change}
              aria-current={here ? "page" : undefined}
              className={`grid h-11 place-items-center text-[16px] font-medium transition-colors ${here ? "bg-ink text-white" : "text-[#3f4654] hover:text-slate-950"}`}
            >
              {text[k].tab}
            </Link>
          );
        })}
      </nav>}
      <div onChange={keep} className={`space-y-6 ${admit ? "" : "mt-8"}`}>
        {notice && !isNew ? <FormNotice tone="done">{notice}</FormNotice> : null}
        {isNew ? (
          <AuthForm key="register" action={registerAction} submitLabel={text.register.submit} pendingLabel={text.wait} errors={text.errors} successTitle={text.register.sentTitle} successMessage={text.register.sent}>
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <FormField id="name" name="name" label={text.name} autoComplete="name" maxLength={100} defaultValue={kept.name} hint={text.register.nameHint} />
            <FormField id="email" name="email" type="email" label={text.email} autoComplete="email" maxLength={254} defaultValue={kept.email} />
            <FormField id="password" name="password" type="password" label={text.password} autoComplete="new-password" maxLength={1024} hint={text.register.passwordHint} reveal={{ show: text.show, hide: text.hide }} />
          </AuthForm>
        ) : (
          <AuthForm key="login" action={loginAction} submitLabel={text.login.submit} pendingLabel={text.wait} errors={text.errors}>
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <FormField id="email" name="email" type="email" label={text.email} autoComplete="email" maxLength={254} defaultValue={kept.email} />
            <FormField id="password" name="password" type="password" label={text.password} autoComplete="current-password" maxLength={1024} reveal={{ show: text.show, hide: text.hide }} />
          </AuthForm>
        )}
      </div>
      {isNew ? null : (
        <Link href="/forgot-password" className="mt-4 flex w-fit min-h-11 items-center text-[16px] font-medium text-brand-600 hover:underline">
          {text.forgot}
        </Link>
      )}
      {admit ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[16px]">
          {admit.ask}
          <Link href="/admission" className="inline-flex min-h-11 items-center font-medium text-brand-600 underline underline-offset-4">{admit.label}</Link>
        </p>
      ) : null}
      <p className={`flex gap-3 border-t border-slate-950/15 pt-5 text-[15px] leading-snug text-[#3f4654] ${isNew ? "mt-8" : "mt-4"}`}>
        <Icon name="shield" className="h-5 w-5 text-brand-600" />
        {text.safety}
      </p>
    </AuthShell>
  );
}
