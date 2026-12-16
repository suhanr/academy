"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/Icon";

export type SideNavItem = { href: string; label: string; icon: IconName; badge?: number; exact?: boolean };

/** Sidebar links; the current section is filled in signal blue. */
export function SideNav({ items, label }: { items: SideNavItem[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {items.map((item) => {
        const active = item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-3 rounded-sm px-3 text-sm transition-colors ${
              active ? "bg-brand-600 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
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
    </nav>
  );
}
