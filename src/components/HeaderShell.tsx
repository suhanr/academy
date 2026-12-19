"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/**
 * The navigation card floats at the top. On the home page it hovers over the hero as frosted glass and turns
 * solid navy once the hero has been scrolled past; everywhere else it is solid and the header holds its space
 * in the page flow, so content starts below the card. The header itself never catches clicks, only the card.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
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

  return (
    <header
      data-solid={!overlay || scrolled ? "" : undefined}
      className={`group no-print pointer-events-none z-40 text-white ${overlay ? "fixed inset-x-0 top-0 h-[72px]" : "sticky top-0 h-[72px]"}`}
    >
      {children}
    </header>
  );
}
