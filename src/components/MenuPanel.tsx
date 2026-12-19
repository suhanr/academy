"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The "Menu" button of the header and the panel it opens. The panel is a square card under the bar that grows
 * downwards; its rows come in one after another, each with a small marker, the page name and an arrow, and
 * thin lines between them. Language and log in sit at the foot. It closes with the button, Esc, a click
 * outside, or when the page changes.
 */
export function MenuPanel({ items, menuLabel, closeLabel, children }: { items: { href: string; label: string; num: string }[]; menuLabel: string; closeLabel: string; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(60); // where the header ends, so the panel sits right under it with no gap
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const header = ref.current?.closest("header");
      if (header) setTop(Math.round(header.getBoundingClientRect().bottom));
    };
    measure();
    window.addEventListener("resize", measure);
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} data-menu-open={open ? "" : undefined} className="order-last dt:order-none">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label={open ? closeLabel : menuLabel}
        className="flex h-10 cursor-pointer items-center gap-2 px-2 text-base font-medium sm:px-3"
      >
        <span className={open ? "hidden" : ""}>{menuLabel}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-5 w-5 ${open ? "" : "hidden"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
          <path d="M5 5l14 14M19 5L5 19" />
        </svg>
      </button>

      <div
        id="site-menu"
        style={{ top, ["--menu-top" as string]: `${top}px` }}
        inert={!open}
        className={`fixed inset-x-0 bottom-0 z-50 border-t border-white/12 bg-ink transition-[opacity,visibility] duration-200 tb:inset-x-auto tb:bottom-auto tb:left-1/2 tb:w-[min(calc(100vw-1.5rem),30rem)] tb:-translate-x-1/2 tb:border tb:shadow-[0_18px_50px_-14px_rgb(0_0_0/0.65)] ${open ? "visible opacity-100" : "invisible opacity-0"}`}
      >
        <div className={`grid h-full transition-[grid-template-rows] duration-300 ease-out tb:h-auto ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
          <div className="h-full overflow-y-auto overflow-x-hidden tb:h-auto tb:max-h-[calc(100dvh-var(--menu-top)-12px)]">
            <nav aria-label="Main">
              <ul>
                {items.map((n, i) => (
                  <li
                    key={n.href}
                    className="border-t border-white/10 transition-[opacity,transform] duration-300 first:border-t-0"
                    style={{ opacity: open ? 1 : 0, transform: open ? "none" : "translateY(-8px)", transitionDelay: open ? `${60 + i * 45}ms` : "0ms" }}
                  >
                    <Link href={n.href} className="group/row flex min-h-[4.5rem] items-center gap-4 px-page text-[28px] text-white/90 tb:min-h-14 tb:gap-4 tb:px-4 tb:text-[22px] transition-colors hover:bg-white/8 hover:text-white">
                      <span aria-hidden="true" className="label w-9 shrink-0 text-[18px]! text-white/65 transition-colors group-hover/row:text-sky tb:w-8 tb:text-[16px]!">{n.num}</span>
                      <span className="min-w-0 flex-1 truncate">{n.label}</span>
                      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0 text-white/50 tb:h-4 tb:w-4 transition-transform group-hover/row:-translate-y-px group-hover/row:translate-x-px group-hover/row:text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
                        <path d="M7 17 17 7M8 7h9v9" />
                      </svg>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div
              className="border-t border-white/10 transition-opacity duration-300"
              style={{ opacity: open ? 1 : 0, transitionDelay: open ? `${60 + items.length * 45}ms` : "0ms" }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
