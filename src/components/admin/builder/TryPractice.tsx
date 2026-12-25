"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Grip, move, useDnd } from "@/components/ui/dnd";
import { checkPractice, publicPractice, type PracticeAnswer, type PracticeContent, type PracticeResult } from "@/lib/practice";
import { FIELD, QUIET } from "./bits";
import { useEnv } from "./context";

/** The practice the way a student does it, checked by the same rules. Nothing is stored. */
export function TryPractice({ title, hint, content, onAgain, onClose }: { title: string; hint: string; content: PracticeContent; onAgain: () => void; onClose: () => void }) {
  const { t, num } = useEnv();
  const [seed] = useState(() => String(Math.random()));
  const shown = publicPractice(content, seed);
  const [order, setOrder] = useState(() => (shown.kind === "WRITE" ? [] : shown.items.map((_, i) => i)));
  const [groups, setGroups] = useState<Record<number, number>>({});
  const [text, setText] = useState("");
  const [checked, setChecked] = useState<number[]>([]);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const { start, drag, over, ghost } = useDnd((d, to) => {
    setResult(null);
    setOrder((o) => move(o, o.indexOf(Number(d.id)), to.index));
  });

  const answer = (): PracticeAnswer => (shown.kind === "ORDER" ? order : shown.kind === "SORT" ? shown.items.map((_, i) => groups[i] ?? -1) : { text, checked });
  const complete = shown.kind !== "SORT" || Object.keys(groups).length === shown.items.length;

  return (
    <section aria-label={t("builder.practice.try")} className="border-t-4 border-brand-600 bg-white p-5">
      {ghost}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="label text-brand-700">{t("builder.try.label")}</p>
          <p className="jost mt-1.5 text-[24px] normal-case">{title}</p>
        </div>
        <button type="button" aria-label={t("builder.close")} onClick={onClose} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center text-slate-600 hover:text-brand-600"><Icon name="close" /></button>
      </div>

      {shown.kind === "ORDER" ? (
        <ol data-list="try" data-accepts="try" className="mt-4 space-y-1.5">
          {order.map((item, i) => (
            <li key={item} data-row="try" className={`relative flex items-center bg-paper ${drag?.id === String(item) ? "opacity-40" : ""}`}>
              {over?.index === i ? <span className="absolute inset-x-0 -top-[4px] h-[3px] bg-brand-600" /> : null}
              {over?.index === i + 1 && i === order.length - 1 ? <span className="absolute inset-x-0 -bottom-[4px] h-[3px] bg-brand-600" /> : null}
              <Grip
                id={`try-${item}`}
                label={t("builder.practice.moveLine", { n: i + 1 })}
                className="min-h-12"
                onPointerDown={start({ kind: "try", id: String(item), label: shown.items[item]! })}
                onKeyDown={(e) => {
                  const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                  if (!by || order[i + by] === undefined) return;
                  e.preventDefault();
                  setResult(null);
                  setOrder(move(order, i, by < 0 ? i - 1 : i + 2));
                  requestAnimationFrame(() => document.getElementById(`try-${item}`)?.focus());
                }}
              />
              <span className="w-7 text-[16px] font-semibold text-brand-600">{num(i + 1)}</span>
              <span className="min-w-0 flex-1 break-words py-2.5 pr-3 text-[16px]">{shown.items[item]}</span>
            </li>
          ))}
        </ol>
      ) : shown.kind === "SORT" ? (
        <ul className="mt-4 space-y-2">
          {shown.items.map((item, i) => (
            <li key={i} className="bg-paper p-3">
              <p className="break-words text-[16px]">{item}</p>
              <div role="radiogroup" aria-label={item} className="mt-2 flex flex-wrap gap-1.5">
                {shown.groups.map((g, k) => (
                  <button key={k} type="button" role="radio" aria-checked={groups[i] === k} onClick={() => { setResult(null); setGroups({ ...groups, [i]: k }); }} className={`min-h-11 cursor-pointer px-3 text-[15px] font-medium ${groups[i] === k ? "bg-brand-600 text-white" : "bg-white text-slate-700 hover:text-brand-600"}`}>{g}</button>
                ))}
              </div>
              {result?.why?.[i] ? <p className="mt-2 text-[15px] text-slate-700">{result.why[i]}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="whitespace-pre-line text-[16px]">{shown.task}</p>
          <textarea rows={5} value={text} aria-label={t("builder.practice.task")} onChange={(e) => { setResult(null); setText(e.target.value); }} className={FIELD} />
          <p className="text-[15px] text-slate-600">{t("builder.try.chars", { n: [...text.trim()].length, of: shown.minChars })}</p>
          {shown.checklist.map((c, i) => (
            <label key={i} className="flex min-h-11 cursor-pointer items-center gap-3 text-[16px]">
              <input type="checkbox" checked={checked.includes(i)} onChange={(e) => { setResult(null); setChecked(e.target.checked ? [...checked, i] : checked.filter((x) => x !== i)); }} className="h-5 w-5 accent-brand-600" />
              {c}
            </label>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!complete} onClick={() => setResult(checkPractice(content, seed, answer()))} className="btn-gloss disabled:opacity-50">{t("builder.try.check")}</button>
        <button type="button" onClick={onAgain} className={QUIET}>{t("builder.try.again")}</button>
      </div>
      <div role="status">
        {result ? (
          <div className={`mt-3 border-l-4 p-4 text-[16px] ${result.passed ? "border-emerald-600 bg-emerald-50" : "border-amber-500 bg-amber-50"}`}>
            <p className="font-medium">{result.passed ? t("builder.try.passed") : shown.kind === "WRITE" ? t("builder.try.writeMore") : t("builder.try.wrong", { n: result.wrong })}</p>
            {!result.passed && hint ? <p className="mt-1">{hint}</p> : null}
            {result.sample ? <p className="mt-2 whitespace-pre-line text-slate-800">{result.sample}</p> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
