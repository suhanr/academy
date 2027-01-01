"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Work areas: they get the one-line footer instead of the big public one. */
const WORK = /^\/(dashboard|portal|admin|learn|login|register|forgot-password|reset-password|verify-email)(\/|$)/;

export function FooterSwitch({ full, slim }: { full: ReactNode; slim: ReactNode }) {
  return WORK.test(usePathname()) ? slim : full;
}
