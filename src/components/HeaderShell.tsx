"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The bar always sticks to the top. On the home page it floats over the hero, transparent, and
 * turns solid navy once the page is scrolled; everywhere else it is solid navy. Open menus close
 * when the page changes.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  const overlay = pathname === "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    const frame = requestAnimationFrame(update); // the browser may restore a scrolled position on reload
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
    };
  }, []);

  useEffect(() => {
    ref.current?.querySelectorAll("details[open]").forEach((d) => d.removeAttribute("open"));
  }, [pathname]);

  return (
    <header ref={ref} className={`no-print z-40 text-white has-[details[open]]:bg-ink ${overlay ? `fixed inset-x-0 top-0 transition-colors dt:top-[26px] dt:[--hdr:104px] duration-200 ${scrolled ? "bg-ink" : ""}` : "sticky top-0 bg-ink"}`}>
      {children}
    </header>
  );
}
