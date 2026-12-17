"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

export type SideNavItem = { href: string; label: string; icon: IconName; badge?: number; exact?: boolean };

/**
 * Sidebar links; the current section is filled in signal blue. On phones the list folds into
 * one button that names the current section and opens the full list under it.
 */
export function SideNav({ items, label }: { items: SideNavItem[]; label: string }) {
  const path = usePathname();
  // The list is open only for the page it was opened on, so it folds again after navigating.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const isActive = (item: SideNavItem) => (item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`));
  const current = items.find(isActive) ?? items[0];
  const waiting = items.reduce((sum, i) => sum + (i.badge ?? 0), 0);

  return (
    <nav aria-label={label}>
      {current ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls="side-nav-list"
          onClick={() => setOpenOn(open ? null : path)}
          className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-sm bg-brand-600 px-3 text-sm text-white lg:hidden"
        >
          <Icon name={current.icon} className="h-4 w-4" />
          <span className="truncate">{current.label}</span>
          {waiting > 0 && !open ? <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[0.7rem] font-semibold text-slate-950">{waiting}</span> : null}
          <Icon name="chevronDown" className={`ml-auto h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      ) : null}
      <div id="side-nav-list" className={`${open ? "mt-2 flex" : "hidden"} flex-col gap-1 lg:mt-0 lg:flex`}>
        {items.map((item) => {
          const active = isActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-sm px-3 text-sm transition-colors ${active ? "bg-brand-600 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}
            >
              <Icon name={item.icon} className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.label}</span>
              {item.badge ? (
                <span className={`ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.7rem] font-semibold ${active ? "bg-white text-brand-700" : "bg-amber-400 text-slate-950"}`}>
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
