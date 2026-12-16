"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";

// Client component (needs the current URL to highlight the open lesson), so it must not import
// src/lib/i18n. The server layout passes in everything already translated and formatted.
export type SidebarModule = {
  id: string;
  title: string;
  lessons: Array<{ id: string; title: string; meta: string; completed: boolean }>;
};

export function LearnSidebar({
  base,
  courseTitle,
  percent,
  progressText,
  modules,
  labels,
  certificateHref,
}: {
  base: string;
  courseTitle: string;
  percent: number;
  progressText: string;
  modules: SidebarModule[];
  labels: { contents: string; completed: string; certificate: string };
  certificateHref: string | null;
}) {
  const pathname = usePathname();
  return (
    <aside aria-label={labels.contents} className="space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <Link href={base} className="font-semibold leading-snug hover:text-indigo-700">
          {courseTitle}
        </Link>
        <ProgressBar percent={percent} label={courseTitle} className="mt-3" />
        <p className="mt-2 text-xs text-slate-600">{progressText}</p>
        {certificateHref ? (
          <Link
            href={certificateHref}
            className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Icon name="award" className="h-4 w-4" />
            {labels.certificate}
          </Link>
        ) : null}
      </div>
      <nav className="space-y-3">
        {modules.map((m) => {
          const hasCurrent = m.lessons.some((l) => pathname.endsWith(`/${encodeURIComponent(l.id)}`));
          return (
            <details key={m.id} open={hasCurrent || modules.length <= 3} className="rounded-2xl border border-slate-200 bg-white shadow-card">
              <summary className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 hover:bg-slate-50">
                <h2 className="text-sm font-semibold text-slate-800">{m.title}</h2>
                <Icon name="chevronDown" className="chevron h-4 w-4 text-slate-500 transition-transform" />
              </summary>
              <ul className="border-t border-slate-100 py-1">
                {m.lessons.map((l) => {
                  const current = pathname.endsWith(`/${encodeURIComponent(l.id)}`);
                  return (
                    <li key={l.id}>
                      <Link
                        href={`${base}/${encodeURIComponent(l.id)}`}
                        aria-current={current ? "page" : undefined}
                        className={`flex items-start gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-indigo-50 ${current ? "bg-indigo-50 font-semibold text-indigo-800" : "text-slate-800"}`}
                      >
                        <span
                          aria-label={l.completed ? labels.completed : undefined}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${l.completed ? "border-emerald-500 bg-emerald-500 text-white" : current ? "border-indigo-600 text-indigo-600" : "border-slate-300 text-transparent"}`}
                        >
                          {l.completed ? <Icon name="check" className="h-3 w-3" /> : current ? <Icon name="play" className="h-2.5 w-2.5" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block leading-snug">{l.title}</span>
                          {l.meta ? <span className="text-xs font-normal text-slate-500">{l.meta}</span> : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </nav>
    </aside>
  );
}
