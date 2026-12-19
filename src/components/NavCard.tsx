"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The site navigation: a small floating card with the logo and one square button. The button opens the card
 * downwards (it grows, the rows come in one after another) into a list of links, each with a small marker, its
 * name and an arrow, separated by thin lines; the account and language controls sit under the list. Everything
 * is square: no rounded corners. It closes with the button, Esc, a click outside, or when the page changes.
 *
 * On the home page it floats as frosted glass over the hero and turns solid once the hero is behind it (the
 * header around it sets data-solid); everywhere else it is solid.
 */
export function NavCard({
  brand,
  items,
  menuLabel,
  children,
}: {
  brand: ReactNode;
  items: { href: string; label: string }[];
  menuLabel: string;
  /** Under the list: language, account or log in / register. */
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className={`pointer-events-auto absolute left-1/2 top-3 w-[min(calc(100vw-1.5rem),26rem)] -translate-x-1/2 border border-white/12 shadow-[0_18px_50px_-14px_rgb(0_0_0/0.65)] transition-colors duration-300 ${
        open ? "bg-ink" : "bg-ink/55 backdrop-blur-md group-data-[solid]:bg-ink"
      }`}
    >
      <div className="flex items-center justify-between gap-3 py-2 pl-3 pr-2">
        {brand}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="site-nav"
          aria-label={menuLabel}
          title={menuLabel}
          className="relative grid h-9 w-9 shrink-0 cursor-pointer place-items-center bg-white text-ink transition-colors hover:bg-sky focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8fc6ff]"
        >
          <span aria-hidden="true" className="relative block h-3 w-[18px]">
            <span className={`absolute left-0 h-[2px] w-full bg-current transition-all duration-300 ${open ? "top-[5px] rotate-45" : "top-0"}`} />
            <span className={`absolute left-0 top-[5px] h-[2px] bg-current transition-all duration-300 ${open ? "w-full opacity-0" : "w-3/4"}`} />
            <span className={`absolute left-0 h-[2px] w-full bg-current transition-all duration-300 ${open ? "top-[5px] -rotate-45" : "top-[10px]"}`} />
          </span>
        </button>
      </div>

      {/* The card grows downwards. */}
      <div id="site-nav" className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`} inert={!open}>
        <div className="overflow-hidden">
          <nav aria-label="Main">
            <ul>
              {items.map((n, i) => (
                <li
                  key={n.href}
                  className="border-t border-white/10 transition-[opacity,transform] duration-300"
                  style={{ opacity: open ? 1 : 0, transform: open ? "none" : "translateY(-8px)", transitionDelay: open ? `${80 + i * 45}ms` : "0ms" }}
                >
                  <Link href={n.href} className="group/row flex min-h-12 items-center gap-3 px-3 text-[17px] text-white/90 transition-colors hover:bg-white/8 hover:text-white">
                    <span aria-hidden="true" className="h-[7px] w-[7px] shrink-0 border border-white/45 transition-colors group-hover/row:border-sky group-hover/row:bg-sky" />
                    <span className="min-w-0 flex-1 truncate">{n.label}</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-white/50 transition-transform group-hover/row:-translate-y-px group-hover/row:translate-x-px group-hover/row:text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
                      <path d="M7 17 17 7M8 7h9v9" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div
            className="border-t border-white/10 transition-opacity duration-300"
            style={{ opacity: open ? 1 : 0, transitionDelay: open ? `${80 + items.length * 45}ms` : "0ms" }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
