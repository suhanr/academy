import type { ReactNode } from "react";

/** The running head of a chapter: \index, the name dimmed, and a bracketed note on the right. */
export function Head({ index, title, note, tone = "dark" }: { index: ReactNode; title?: string; note?: string; tone?: "dark" | "light" | "blue" }) {
  const cls = tone === "light" ? "on-light text-slate-950" : tone === "blue" ? "on-blue text-white" : "text-white";
  const dim = tone === "light" ? "text-[#3f4654]" : "opacity-70";
  return (
    <div className={`sec-head label ${cls}`}>
      <span className="flex gap-4">
        <span>\{index}</span>
        <span className={dim}>{title}</span>
      </span>
      {note ? <span className={`${dim} hidden text-right tb:inline`}>[ {note} ]</span> : null}
    </div>
  );
}

export function TitleRow({ id, title, lead, tone = "dark" }: { id: string; title: string; lead?: string; tone?: "dark" | "light" }) {
  return (
    <div className="flex flex-col gap-6 pt-12 dt:flex-row dt:items-end dt:justify-between">
      <h2 id={id} className={`jost t-h2 max-w-5xl ${tone === "light" ? "text-slate-950" : "text-white"}`}>
        {title}
      </h2>
      {lead ? <p className={`max-w-[440px] text-[17px] leading-[1.55] ${tone === "light" ? "text-[#3f4654]" : "text-white/75"}`}>{lead}</p> : null}
    </div>
  );
}

/** The top of every inner public page: the hero's blue ground, a running head, one big title and a lead. */
export function PageHead({ crumb, label, note, title, lead, children }: { crumb: ReactNode; label?: string; note?: string; title: string; lead?: string; children?: ReactNode }) {
  return (
    <section className="page-head bg-[linear-gradient(#0a4a9e_0%,#07306a_55%,#010916_100%)] px-page pb-14 pt-8 text-white tb:pb-20">
      <Head index={crumb} title={label} note={note} />
      <h1 className="jost mt-10 max-w-5xl break-words text-[40px] font-medium! leading-[1.16]! tb:mt-14 tb:text-[64px] dt:text-[76px]">{title}</h1>
      {lead ? <p className="mt-6 max-w-2xl text-[18px] leading-[1.6] text-white/85 tb:text-[19px]">{lead}</p> : null}
      {children}
    </section>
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
