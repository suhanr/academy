import type { ReactNode } from "react";
import { SideNav, type SideNavItem } from "./SideNav";

/**
 * Two-pane workspace used by the student portal and the admin panel: a night-navy sidebar that
 * stays put on wide screens (a scrolling tab strip on phones) and a light working area.
 */
export function PortalShell({ head, items, navLabel, foot, children }: { head: ReactNode; items: SideNavItem[]; navLabel: string; foot?: ReactNode; children: ReactNode }) {
  return (
    // A page that needs room (the course builder) puts data-wide on its own root element.
    <div className="mx-auto grid max-w-[76rem] grid-cols-1 gap-5 px-3.5 py-4 has-[[data-wide]]:max-w-[92rem] sm:px-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-6 lg:py-6 lg:has-[[data-wide]]:grid-cols-[14.5rem_minmax(0,1fr)]">
      {/* min-w-0: on phones the nav is a scrolling strip, so it must not widen the column. */}
      <aside className="no-print min-w-0 self-start rounded-md bg-ink p-3 text-white lg:sticky lg:top-[4.5rem] lg:p-4">
        <div className="border-b border-white/10 px-1 pb-4">{head}</div>
        <div className="pt-3">
          <SideNav items={items} label={navLabel} />
        </div>
        {foot ? <div className="mt-4 hidden lg:block">{foot}</div> : null}
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A white work panel with an optional title row. */
export function Panel({ title, aside, className = "", children }: { title?: ReactNode; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-md border border-slate-200 bg-white p-5 ${className}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg">{title}</h2>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Figure tile for the top of an overview page. */
export function StatTile({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "blue" | "green" | "amber" | "rose" }) {
  const color = { ink: "text-slate-950", blue: "text-brand-600", green: "text-emerald-600", amber: "text-amber-600", rose: "text-rose-600" }[tone];
  return (
    <div className="rounded-md border border-slate-200 bg-white p-4 sm:p-5">
      <p className="text-sm text-slate-600">{label}</p>
      <p className={`mt-2 font-[family-name:var(--font-display)] text-3xl leading-none sm:text-4xl ${color}`}>{value}</p>
    </div>
  );
}
