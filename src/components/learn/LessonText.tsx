import { Fragment } from "react";
import { parseLessonText, type Inline } from "@/lib/lesson-text";

function Line({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => (p.bold ? <strong key={i} className="font-semibold text-slate-950">{p.text}</strong> : <Fragment key={i}>{p.text}</Fragment>))}
    </>
  );
}

/** A lesson's reading text (markup: src/lib/lesson-text.ts), set on a light ground. */
export function LessonText({ source, promptLabel }: { source: string; promptLabel: string }) {
  return (
    <div className="max-w-[44rem] space-y-5 break-words text-[18px] leading-[1.75] text-slate-800">
      {parseLessonText(source).map((n, i) => {
        if ("items" in n) {
          const List = n.type;
          return (
            <List key={i} start={n.type === "ol" ? n.start : undefined} className={`space-y-2 pl-6 marker:font-semibold marker:text-brand-600 ${n.type === "ol" ? "list-decimal [&:lang(bn)]:list-[bengali]" : "list-[square]"}`}>
              {n.items.map((it, k) => <li key={k} className="pl-1"><Line parts={it} /></li>)}
            </List>
          );
        }
        if (n.type === "h") return <h2 key={i} className="jost pt-4 text-[26px] normal-case leading-[1.25]! text-slate-950 tb:text-[30px]"><Line parts={n.text} /></h2>;
        if (n.type === "p") return <p key={i} className="whitespace-pre-line"><Line parts={n.text} /></p>;
        if (n.type === "key") return <p key={i} className="border-l-4 border-brand-600 bg-brand-50 px-5 py-4 text-[20px] font-medium leading-[1.55] text-slate-950"><Line parts={n.text} /></p>;
        if (n.type === "prompt")
          return (
            <figure key={i} className="bg-ink p-5 text-white">
              <figcaption className="label text-sky">{promptLabel}</figcaption>
              <p className="mt-3 whitespace-pre-line text-[17px] leading-[1.65]">{n.text}</p>
            </figure>
          );
        if (n.type === "image")
          // eslint-disable-next-line @next/next/no-img-element
          return <img key={i} src={n.src} alt={n.alt} loading="lazy" className="w-full" />;
        return null;
      })}
    </div>
  );
}
