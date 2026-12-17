"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * On the home page the bar floats over the hero, transparent; everywhere else it is a solid navy
 * bar that sticks to the top. Open menus close when the page changes.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  const overlay = pathname === "/";

  useEffect(() => {
    ref.current?.querySelectorAll("details[open]").forEach((d) => d.removeAttribute("open"));
  }, [pathname]);

  return (
    <header ref={ref} className={`no-print z-40 text-white has-[details[open]]:bg-ink ${overlay ? "absolute inset-x-0 top-0" : "sticky top-0 bg-ink"}`}>
      {children}
    </header>
  );
}
