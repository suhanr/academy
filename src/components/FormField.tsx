"use client";

import { useState } from "react";

/** One underlined field. With `reveal`, a password can be shown, so nobody has to type it twice. */
export function FormField({
  id,
  name,
  label,
  type = "text",
  autoComplete,
  maxLength,
  hint,
  defaultValue,
  reveal,
}: {
  id: string;
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete: string;
  maxLength: number;
  hint?: string;
  defaultValue?: string;
  /** The two words of the show button of a password field. */
  reveal?: { show: string; hide: string };
}) {
  const [shown, setShown] = useState(false);
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label id={`${id}-label`} htmlFor={id} className="block text-[15px] font-medium text-[#3f4654]">
        {label}
      </label>
      <div className="flex items-end border-b border-slate-950/30 transition-colors focus-within:border-brand-600 focus-within:shadow-[0_1px_0_var(--color-brand-600)] hover:border-slate-950/60">
        <input
          id={id}
          name={name}
          type={type === "password" && shown ? "text" : type}
          required
          autoComplete={autoComplete}
          autoCapitalize={type === "text" ? undefined : "none"}
          spellCheck={type === "text" ? undefined : false}
          maxLength={maxLength}
          defaultValue={defaultValue}
          aria-describedby={hintId}
          className="h-12 w-full min-w-0 flex-1 bg-transparent text-[18px] text-slate-950 outline-none"
        />
        {reveal ? (
          <button type="button" aria-pressed={shown} aria-describedby={`${id}-label`} onClick={() => setShown((v) => !v)} className="h-12 shrink-0 cursor-pointer px-3 text-[15px] font-medium text-brand-600 hover:text-brand-700">
            {shown ? reveal.hide : reveal.show}
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="mt-2 text-[15px] text-[#3f4654]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
