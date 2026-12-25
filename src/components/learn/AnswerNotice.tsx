"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";

const KEY = "answer-seen";
const CHANGED = "answer-seen";

function subscribe(onChange: () => void) {
  addEventListener(CHANGED, onChange);
  return () => removeEventListener(CHANGED, onChange);
}
function readSeen(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage switched off: the message simply stays
  }
}

/** Tells the student that the trainer has answered, until they look or close it. */
export function AnswerNotice({ id, href, lessonTitle, labels }: { id: string; href: string; lessonTitle: string; labels: { arrived: string; see: string; hide: string } }) {
  // On the server nothing is known about this browser, so the message appears after loading.
  const seen = useSyncExternalStore(subscribe, readSeen, () => id);
  if (seen === id) return null;
  const hide = () => {
    try {
      localStorage.setItem(KEY, id);
    } catch {
      return;
    }
    dispatchEvent(new Event(CHANGED));
  };
  return (
    <div className="px-page">
      <div className="mb-4 flex items-center gap-3 bg-brand-600 pl-4 text-[15px] text-white">
        <p className="min-w-0 flex-1 py-2.5 leading-snug">
          <span className="font-medium">{labels.arrived}</span> <span className="text-white/85">({lessonTitle})</span>
        </p>
        {/* A plain link: the tab on the lesson page follows the browser's own hash events. */}
        <a href={href} onClick={hide} className="flex min-h-11 shrink-0 items-center px-2 font-medium underline underline-offset-4">
          {labels.see}
        </a>
        <button type="button" onClick={hide} aria-label={labels.hide} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center hover:bg-white/15">
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
