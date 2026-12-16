"use client";

import { Icon } from "@/components/ui/Icon";

export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-brand-600 px-5 font-semibold text-white shadow-md shadow-brand-600/25 transition-colors hover:bg-brand-700"
    >
      <Icon name="print" className="h-4 w-4" />
      {label}
    </button>
  );
}
