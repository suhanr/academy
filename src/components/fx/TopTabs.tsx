"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Tab = { id: string; label: string };

/**
 * A thin strip of "file tabs" across the top of the home page (desktop only), like the tabs of a code
 * editor: one per chapter, and the one you are reading is lit. Clicking a tab scrolls to its chapter.
 */
export function TopTabs({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const [list, setList] = useState(tabs);

  useEffect(() => {
    if (pathname !== "/") return;
    const els = tabs.map((t) => document.getElementById(t.id)).filter((e): e is HTMLElement => !!e);
    const present = requestAnimationFrame(() => setList(tabs.filter((t) => els.some((e) => e.id === t.id)))); // only chapters this page really has
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-35% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      cancelAnimationFrame(present);
      io.disconnect();
    };
  }, [pathname, tabs]);

  if (pathname !== "/") return null;
  return (
    <nav aria-label="Chapters" className="toptabs no-print fixed inset-x-0 top-0 z-[45] hidden h-[26px] items-stretch dt:flex">
      {list.map((t) => (
        <a key={t.id} href={`#${t.id}`} aria-current={active === t.id ? "true" : undefined} className={`toptab ${active === t.id ? "is-active" : ""}`}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}
