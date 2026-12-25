"use client";

import { useEffect, type ReactNode, type SyntheticEvent } from "react";

const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The reader's name, faint and tilted, as a tile that repeats over the whole block. */
function tile(mark: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="190"><text x="12" y="150" transform="rotate(-18 12 150)" font-family="sans-serif" font-size="15" fill="#010916" fill-opacity="0.055">${xml(mark)}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The student's own fields inside the block stay normal fields. */
const isField = (e: SyntheticEvent) => e.target instanceof HTMLElement && e.target.closest("input, textarea") !== null;
const block = (e: SyntheticEvent) => {
  if (!isField(e)) e.preventDefault();
};

/**
 * Paid lesson text: no selecting, copying, dragging, right click, printing or saving, and the
 * reader's name lies faintly behind it. It makes copying a nuisance, not impossible; the text itself
 * stays plain text for screen readers.
 */
export function ProtectedText({ mark, printNote, className = "", children }: { mark: string; printNote: string; className?: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["p", "s"].includes(e.key.toLowerCase())) e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <div
        onCopy={block}
        onCut={block}
        onDragStart={block}
        onContextMenu={block}
        style={{ backgroundImage: tile(mark) }}
        className={`select-none [-webkit-touch-callout:none] print:hidden [&_:is(input,textarea)]:select-text ${className}`}
      >
        {children}
      </div>
      <p className="hidden p-6 print:block">{printNote}</p>
    </>
  );
}
