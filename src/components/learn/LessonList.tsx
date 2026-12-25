"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState, type MouseEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import type { LessonState } from "@/lib/lesson-state";

// Client component (it follows the current URL), so it must not import src/lib/i18n: the server
// layout passes in everything already translated and formatted.
export type ListModule = {
  id: string;
  no: string;
  title: string;
  done: boolean;
  lessons: Array<{ id: string; title: string; length: string; state: LessonState }>;
};
export type ListProps = {
  base: string;
  modules: ListModule[];
  /** The module to show when no lesson is open (cards, end of the course). */
  startModule: string | null;
  /** Flashcards and the certificate, when there are any. */
  extras: Array<{ href: string; icon: "layers" | "award"; label: string; note?: string }>;
  labels: { contents: string } & Record<LessonState, string>;
};

/** The course as a list: one module open at a time, every lesson with its state. */
export function LessonList({ base, modules, startModule, extras, labels }: ListProps) {
  const pathname = usePathname();
  const uid = useId();
  const isHere = (id: string) => pathname === `${base}/${encodeURIComponent(id)}`;
  const here = modules.find((m) => m.lessons.some((l) => isHere(l.id)))?.id ?? startModule;
  // What the student opened by hand counts until they go to another page.
  const [picked, setPicked] = useState<{ path: string; id: string | null }>({ path: pathname, id: here });
  const open = picked.path === pathname ? picked.id : here;

  return (
    <nav aria-label={labels.contents} className="bg-[#0a1832] text-white">
      <ol>
        {modules.map((m) => (
          <li key={m.id} className="border-b border-white/10">
            <button
              type="button"
              aria-expanded={open === m.id}
              aria-controls={`${uid}-${m.id}`}
              onClick={() => setPicked({ path: pathname, id: open === m.id ? null : m.id })}
              className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-[16px] font-medium leading-snug hover:bg-white/5"
            >
              <span className="w-6 shrink-0 text-white/55">{m.no}</span>
              <span className="min-w-0 flex-1 break-words">{m.title}</span>
              {m.done ? (
                <Icon name="check" className="h-4 w-4 text-sky" label={labels.done} />
              ) : (
                <Icon name="chevronDown" className={`h-4 w-4 text-white/50 transition-transform ${open === m.id ? "rotate-180" : ""}`} />
              )}
            </button>
            <ul id={`${uid}-${m.id}`} className={open === m.id ? "pb-2" : "hidden"}>
              {m.lessons.map((l) => {
                const current = isHere(l.id);
                return (
                  <li key={l.id}>
                    <Link
                      href={`${base}/${encodeURIComponent(l.id)}`}
                      prefetch={false}
                      aria-current={current ? "page" : undefined}
                      className={`flex min-h-12 items-center gap-3 px-4 py-2 text-[15px] leading-snug ${current ? "bg-brand-600 text-white" : "text-white/75 hover:bg-white/5 hover:text-white"}`}
                    >
                      <Icon name={l.state === "done" ? "check" : l.state === "locked" ? "lock" : "play"} className={`h-4 w-4 ${l.state === "done" && !current ? "text-sky" : ""}`} label={labels[l.state]} />
                      <span className="min-w-0 flex-1 break-words">{l.title}</span>
                      {l.length ? <span className={`shrink-0 text-[13px] ${current ? "text-white/85" : "text-white/55"}`}>{l.length}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {extras.map((x) => (
        <Link
          key={x.href}
          href={x.href}
          aria-current={pathname === x.href ? "page" : undefined}
          className={`flex min-h-14 items-center gap-3 border-b border-white/10 px-4 py-2 text-[16px] font-medium ${pathname === x.href ? "bg-brand-600" : "hover:bg-white/5"}`}
        >
          <Icon name={x.icon} className="h-4 w-4" />
          <span className="min-w-0 flex-1">{x.label}</span>
          {x.note ? <span className="shrink-0 text-[13px] text-white/75">{x.note}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** The same list on phones and tablets, in a sheet that slides over the page. */
export function LessonListSheet({ title, openLabel, closeLabel, ...list }: ListProps & { title: string; openLabel: string; closeLabel: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const show = () => {
    setOpen(true);
    dialog.current?.showModal();
  };
  // A tap next to the sheet lands on the dialog itself; a tap on a link leaves the page.
  const maybeClose = (e: MouseEvent<HTMLDialogElement>) => {
    const target = e.target as HTMLElement;
    if (target === e.currentTarget || target.closest("a")) dialog.current?.close();
  };
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={show} className="btn-ghost min-h-11! cursor-pointer gap-2! px-3! dt:hidden!">
        <Icon name="menu" className="h-4 w-4" />
        {openLabel}
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        onClose={() => setOpen(false)}
        onClick={maybeClose}
        className="m-0 ml-auto h-dvh max-h-none w-[min(24rem,calc(100vw-2.5rem))] max-w-none bg-[#0a1832] text-white transition-transform duration-300 backdrop:bg-ink/70 starting:open:translate-x-12"
      >
        {open ? (
          <div className="flex min-h-full flex-col overscroll-contain">
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-white/10 bg-[#0a1832] py-2 pl-4 pr-2">
              <p className="min-w-0 flex-1 text-[16px] font-medium leading-snug">{title}</p>
              <button type="button" aria-label={closeLabel} onClick={() => dialog.current?.close()} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center hover:bg-white/10">
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>
            <LessonList {...list} />
          </div>
        ) : null}
      </dialog>
    </>
  );
}
