import type { ComponentProps } from "react";

/** A labelled input for the forms of this page. */
export function Field({ label, hint, className = "", ...input }: { label: string; hint?: string } & ComponentProps<"input"> & { id: string; name: string }) {
  return (
    <div>
      <label htmlFor={input.id} className="mb-1.5 block text-[15px] font-medium">
        {label}
      </label>
      <input
        required
        aria-describedby={hint ? `${input.id}-hint` : undefined}
        className={`block min-h-12 w-full border border-slate-300 bg-white px-3.5 text-[17px] hover:border-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 ${className}`}
        {...input}
      />
      {hint ? (
        <p id={`${input.id}-hint`} className="mt-1.5 text-[15px] text-slate-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
