"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

// The open tab lives in the address (#practice, #ask ...), so a link or a button elsewhere on the
// page can open it.
const PICKED = "lesson-tab";

function subscribe(onChange: () => void) {
  addEventListener("hashchange", onChange);
  addEventListener(PICKED, onChange);
  return () => {
    removeEventListener("hashchange", onChange);
    removeEventListener(PICKED, onChange);
  };
}

function pick(id: string) {
  // Without a state of its own Next takes the new address over; otherwise the next refresh drops the hash.
  history.replaceState(null, "", `#${id}`);
  dispatchEvent(new Event(PICKED));
}

/** Opens a tab from somewhere else on the page and takes the student there. */
export function goToTab(id: string) {
  pick(id);
  const tab = document.getElementById(`tab-${id}`);
  tab?.scrollIntoView({ block: "start" });
  tab?.focus({ preventScroll: true });
}

export type LessonTab = { id: string; label: string; panel: ReactNode };

export function LessonTabs({ label, tabs, start }: { label: string; tabs: LessonTab[]; start: string }) {
  const root = useRef<HTMLDivElement>(null);
  // Only the first choice counts: passing the practice must not flip to the quiz under the student.
  const [first] = useState(start);
  const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "");
  const active = [hash, first].find((id) => tabs.some((t) => t.id === id)) ?? tabs[0]?.id;

  useEffect(() => {
    const show = () => {
      if (tabs.some((t) => `#${t.id}` === location.hash)) root.current?.scrollIntoView({ block: "start" });
    };
    show();
    addEventListener("hashchange", show);
    return () => removeEventListener("hashchange", show);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page; the ids do not change while it is open
  }, []);

  const onKey = (e: KeyboardEvent) => {
    const at = tabs.findIndex((t) => t.id === active);
    const to = { ArrowRight: (at + 1) % tabs.length, ArrowLeft: (at + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pick(tabs[to]!.id);
    document.getElementById(`tab-${tabs[to]!.id}`)?.focus();
  };

  return (
    <div ref={root} className="scroll-mt-20 bg-paper text-slate-950">
      <div role="tablist" aria-label={label} onKeyDown={onKey} className="flex">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === active}
            aria-controls={`panel-${t.id}`}
            tabIndex={t.id === active ? 0 : -1}
            onClick={() => pick(t.id)}
            className={`min-h-13 flex-1 scroll-mt-20 cursor-pointer px-1 text-[15px] font-medium leading-tight transition-colors tb:text-[16px] ${t.id === active ? "bg-paper text-slate-950" : "bg-steel text-white/85 hover:text-white"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* Hidden, not removed: a half-written answer or note survives a look at another tab. */}
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
