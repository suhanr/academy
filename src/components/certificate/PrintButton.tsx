"use client";

import { Icon } from "@/components/ui/Icon";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-gloss no-print cursor-pointer">
      <Icon name="print" className="h-4 w-4" />
      {label}
    </button>
  );
}
