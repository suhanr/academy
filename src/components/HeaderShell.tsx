"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The bar always stays at the top. On the home page it is transparent over the hero, as it always was,
 * and turns solid navy only once the hero section has been scrolled past; everywhere else it is solid
 * navy. Open menus close when the page changes.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  const overlay = pathname === "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    // "scrolled" = the hero section has fully scrolled past the top of the viewport
    const update = () => {
      const hero = document.getElementById("hero");
      setScrolled(hero ? hero.getBoundingClientRect().bottom <= 0 : window.scrollY > 8);
    };
    const frame = requestAnimationFrame(update); // the browser may restore a scrolled position on reload
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
    };
  }, [pathname]);

  useEffect(() => {
    ref.current?.querySelectorAll("details[open]").forEach((d) => d.removeAttribute("open"));
  }, [pathname]);

  return (
    <header ref={ref} className={`no-print z-40 text-white has-[details[open]]:bg-ink has-[[data-menu-open]]:bg-ink ${overlay ? `fixed inset-x-0 top-0 transition-colors duration-200 ${scrolled ? "bg-ink" : ""}` : "sticky top-0 bg-ink"}`}>
      {children}
    </header>
  );
}
