import type { ReactNode } from "react";
import { getLang } from "@/lib/i18n";
import { Announcer } from "./Act";
import { SideNav, type SideNavItem } from "./SideNav";

/**
 * Two-pane workspace used by the student portal and the admin panel: a night-navy sidebar that
 * stays put on wide screens (one folding button on phones) and a light working area.
 */
export async function PortalShell({ head, items, navLabel, foot, children }: { head: ReactNode; items: SideNavItem[]; navLabel: string; foot?: ReactNode; children: ReactNode }) {
  const lang = await getLang();
  return (
    // A page that needs room (the course builder) puts data-wide on its own root element.
    <div className="mx-auto grid max-w-[76rem] grid-cols-1 gap-5 px-3.5 py-4 has-[[data-wide]]:max-w-[92rem] sm:px-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-6 lg:py-6 lg:has-[[data-wide]]:grid-cols-[14.5rem_minmax(0,1fr)]">
      {/* min-w-0: a long name must not widen the column. */}
      <aside className="no-print min-w-0 self-start bg-ink p-3 text-white lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:p-4">
        <div className="border-b border-white/10 px-1 pb-4">{head}</div>
        <div className="pt-3">
          <SideNav items={items} label={navLabel} lang={lang} />
        </div>
        {/* A long menu needs the height for itself, so its note only shows on tall screens. */}
        {foot ? <div className={`mt-4 hidden ${items.length > 10 ? "lg:[@media(min-height:62rem)]:block" : "lg:block"}`}>{foot}</div> : null}
      </aside>
      <div className="min-w-0">
        <Announcer>{children}</Announcer>
      </div>
    </div>
  );
}

/** The title row of a portal page: name, one line of help, and room for a link or a button. */
export function PageHead({ title, intro, children }: { title: string; intro?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="jost text-[32px] leading-[1.2]! tb:text-[40px]">{title}</h1>
        {intro ? <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-slate-700">{intro}</p> : null}
      </div>
      {children}
    </header>
  );
}

/** A white work panel with an optional title row. */
export function Panel({ title, aside, className = "", id, children }: { title?: ReactNode; aside?: ReactNode; className?: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-24 bg-white p-5 tb:p-6 ${className}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-[20px] font-medium leading-snug">{title}</h2>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** What a list says when there is nothing in it. */
export function Empty({ children }: { children: ReactNode }) {
  return <div className="space-y-4 bg-white px-5 py-10 text-center text-[17px] leading-relaxed text-slate-700 tb:px-8">{children}</div>;
}

/** Share done, as a square bar. `label` names it for screen readers; the figures stand beside it in the page. */
export function Bar({ percent, label, className = "" }: { percent: number; label: string; className?: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} className={`h-2 bg-slate-200 ${className}`}>
      <div className="h-full bg-brand-600" style={{ width: `${value}%` }} />
    </div>
  );
}
