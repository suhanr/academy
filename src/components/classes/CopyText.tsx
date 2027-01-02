"use client";

import { useState } from "react";

/** A number in large type with a button that copies it; `name` tells a screen reader which number. */
export function CopyText({ value, name, copy, copied }: { value: string; name: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <span translate="no" className="jost select-all break-all text-[24px] leading-none! tb:text-[28px]">{value}</span>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(value).then(() => setDone(true), () => undefined)}
        className="min-h-11 cursor-pointer border border-slate-300 bg-white px-4 text-[16px] font-medium transition-colors hover:border-brand-600 hover:text-brand-700"
      >
        <span aria-live="polite">{done ? copied : copy}</span>
        <span className="sr-only">: {name}</span>
      </button>
    </span>
  );
}
