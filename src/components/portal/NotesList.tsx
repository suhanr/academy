"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionButton } from "@/components/admin/ActionButton";
import { Icon } from "@/components/ui/Icon";
import { deleteNoteAction } from "@/server/study/actions";
import { TOOLS } from "./list-style";

type Group = { id: string; title: string; course: string; href: string; notes: { id: string; body: string; date: string }[] };
type Labels = Record<"search" | "none" | "open" | "delete" | "ask" | "yes" | "no" | "working", string>;

/** The student's notes by lesson; the search looks in the notes and in the lesson and course names. */
export function NotesList({ groups, labels, errors }: { groups: Group[]; labels: Labels; errors: Record<string, string> }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const has = (s: string) => s.toLowerCase().includes(q);
  const found = groups
    .map((g) => (q === "" || has(g.title) || has(g.course) ? g : { ...g, notes: g.notes.filter((n) => has(n.body)) }))
    .filter((g) => g.notes.length > 0);
  return (
    <div className="space-y-5">
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={labels.search} placeholder={labels.search} className="h-13 w-full border border-slate-300 bg-white pl-12 pr-4 text-[17px] placeholder:text-slate-500 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
      </div>
      <p role="status" className={found.length === 0 ? "bg-white px-5 py-8 text-center text-[17px] text-slate-700" : "sr-only"}>
        {found.length === 0 ? labels.none : ""}
      </p>
      {found.map((g) => (
        <section key={g.id} className="bg-white p-5 tb:p-6">
          <p className="text-[15px] text-slate-600">{g.course}</p>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h2 className="text-[20px] font-medium leading-snug">{g.title}</h2>
            <Link href={g.href} className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
              {labels.open}
              <span className="sr-only">: {g.title}</span>
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
            {g.notes.map((n) => (
              <li key={n.id} className="flex flex-wrap items-start justify-between gap-3 py-4 last:pb-0">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="whitespace-pre-wrap break-words text-[17px] leading-relaxed">{n.body}</p>
                  <p className="mt-1 text-[15px] text-slate-600">{n.date}</p>
                </div>
                <div className={TOOLS}>
                  <ActionButton action={deleteNoteAction.bind(null, n.id)} label={labels.delete} pendingLabel={labels.working} errors={errors} confirmText={labels.ask} confirmLabel={labels.yes} cancelLabel={labels.no} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
