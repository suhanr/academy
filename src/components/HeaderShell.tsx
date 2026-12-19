"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * On the home page the bar floats transparent over the hero and scrolls away with it; it only
 * becomes sticky (solid navy) once the hero has been scrolled past. Everywhere else it is always
 * sticky and solid navy. Open menus close when the page changes.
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
    <header ref={ref} className={`no-print z-40 text-white has-[details[open]]:bg-ink ${overlay ? (scrolled ? "fixed inset-x-0 top-0 bg-ink" : "absolute inset-x-0 top-0") : "sticky top-0 bg-ink"}`}>
      {children}
    </header>
  );
}
