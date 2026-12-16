import type { ReactNode } from "react";

/**
 * The running header of a chapter: index, name and a bracketed note on one hairline, the way a
 * printed form labels its sections. `tone` follows the chapter's ground.
 */
export function SectionRule({ index, label, meta, tone = "light" }: { index: string; label: string; meta?: string; tone?: "light" | "dark" | "blue" }) {
  const color = tone === "light" ? "border-slate-300 text-slate-500" : tone === "blue" ? "border-white/30 text-white/80" : "border-white/15 text-slate-400";
  return (
    <div className={`mono grid grid-cols-3 items-center border-t pt-3 ${color}`}>
      <span>\{index}</span>
      <span className="text-center">{label}</span>
      <span className="text-right">{meta ? `[ ${meta} ]` : ""}</span>
    </div>
  );
}

/** A big display title with an optional short paragraph pushed to the right on wide screens. */
export function SectionTitle({ id, title, lead, tone = "light" }: { id?: string; title: string; lead?: ReactNode; tone?: "light" | "dark" | "blue" }) {
  const leadColor = tone === "light" ? "text-slate-600" : tone === "blue" ? "text-white/85" : "text-slate-400";
  return (
    <div className="mt-12 grid items-end gap-6 lg:grid-cols-[3fr_2fr]">
      <h2 id={id} className="display unmask text-5xl sm:text-6xl lg:text-7xl">
        {title}
      </h2>
      {lead ? <p className={`max-w-md text-[0.95rem] leading-relaxed lg:justify-self-end ${leadColor}`}>{lead}</p> : null}
    </div>
  );
}

/** Splits a paragraph into word spans for the scroll-linked line-by-line reveal. */
export function RevealWords({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <p className={`reveal-words ${className}`}>
      {words.map((w, i) => (
        <span key={i}>{w} </span>
      ))}
    </p>
  );
}
