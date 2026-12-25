"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Grip, useDnd } from "@/components/ui/dnd";
import { formatNumber } from "@/lib/format";
import type { PublicPractice } from "@/lib/practice";
import { Passed, TryRow, useTry, type PracticeProps } from "./shared";

type View = Extract<PublicPractice, { kind: "SORT" }>;

/** Put every item into its box: by dragging, or by pressing the name of the box under the item. */
export function SortPractice({ practice, submit, words, after, errors, lang }: PracticeProps<View>) {
  const { items, groups } = practice.view;
  // For each item the box it lies in, or null while it still has to be placed.
  const [boxes, setBoxes] = useState<(number | null)[]>(() => (Array.isArray(practice.last?.answer) ? practice.last.answer : items.map(() => null)));
  const [said, setSaid] = useState("");
  const { outcome, error, pending, send, clear } = useTry(submit, errors, practice.last && { ...practice.last.result, completed: false });
  const passed = outcome?.passed ?? false;
  const left = boxes.filter((b) => b === null).length;

  const put = (item: number, box: number | null) => {
    setBoxes((all) => all.map((b, i) => (i === item ? box : b)));
    clear();
    setSaid(box === null ? words.takenOut.replace("{item}", items[item]!) : words.placedIn.replace("{item}", items[item]!).replace("{group}", groups[box]!));
  };
  const { start, drag, over, ghost } = useDnd((d, to) => put(Number(d.id), to.list === "pool" ? null : Number(to.list)));
  const grip = (item: number) => <Grip label={`${items[item]}: ${words.drag}`} tabIndex={-1} onPointerDown={start({ kind: "item", id: String(item), label: items[item]! })} />;
  const inside = (box: number | null) => items.map((_, i) => i).filter((i) => boxes[i] === box);
  const accepts = passed ? undefined : "item";
  const target = (list: string) => (over?.list === list ? "outline-3 -outline-offset-3 outline-brand-600" : "");

  return (
    <div>
      {ghost}
      {passed ? null : (
        <>
          <p className="mt-2 text-[16px] text-slate-600">{words.sortHelp}</p>
          <div data-list="pool" data-accepts={accepts} className={`mt-5 min-h-16 border border-dashed border-slate-300 p-3 ${target("pool")}`}>
            <p className="text-[15px] font-medium text-slate-600">{left > 0 ? `${words.pool}: ${formatNumber(left, lang)}` : words.poolEmpty}</p>
            <ul className={left > 0 ? "mt-3 space-y-2" : "hidden"}>
              {inside(null).map((item) => (
                <li key={item} data-row="item" className={`flex items-stretch bg-white ${drag?.id === String(item) ? "opacity-40" : ""}`}>
                  {grip(item)}
                  <div className="min-w-0 flex-1 py-3 pr-3 dt:flex dt:items-center dt:justify-between dt:gap-4">
                    <p className="break-words text-[17px] leading-snug">{items[item]}</p>
                    <div role="group" aria-label={items[item]} className="mt-3 flex flex-wrap gap-2 dt:mt-0 dt:shrink-0">
                      {groups.map((g, box) => (
                        <button key={box} type="button" onClick={() => put(item, box)} className="min-h-11 cursor-pointer border border-brand-200 bg-brand-50 px-3 text-left text-[15px] font-medium leading-tight text-brand-700 hover:border-brand-600">
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      <div className="mt-4 grid gap-3 tb:grid-cols-2">
        {groups.map((g, box) => (
          <section key={box} aria-label={g} data-list={box} data-accepts={accepts} className={`min-h-28 bg-brand-100 p-3 ${target(String(box))}`}>
            <h3 className="font-sans text-[17px] font-medium leading-snug text-brand-900">{g}</h3>
            <ul className="mt-3 space-y-2">
              {inside(box).map((item) => (
                <li key={item} data-row="item" className={`flex min-h-12 items-stretch bg-white ${drag?.id === String(item) ? "opacity-40" : ""}`}>
                  {passed ? null : grip(item)}
                  <div className={`min-w-0 flex-1 self-center py-2 ${passed ? "px-4" : ""}`}>
                    <p className="break-words text-[16px] leading-snug">{items[item]}</p>
                    {passed && outcome?.why?.[item] ? <p className="mt-1 text-[15px] leading-relaxed text-slate-600 transition-opacity duration-700 starting:opacity-0">{outcome.why[item]}</p> : null}
                  </div>
                  {passed ? null : (
                    <button type="button" aria-label={`${items[item]}: ${words.back}`} title={words.back} onClick={() => put(item, null)} className="grid w-11 shrink-0 cursor-pointer place-items-center text-slate-500 hover:bg-brand-50 hover:text-brand-600">
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {inside(box).length === 0 ? <p className="text-[15px] text-brand-900/70">{words.boxEmpty}</p> : null}
          </section>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {passed ? (
        <Passed title={words.right} after={after} again={words.again} onAgain={() => { clear(); setBoxes(items.map(() => null)); }} />
      ) : (
        <TryRow
          button={
            <button type="button" onClick={() => send(boxes.map((b) => b ?? 0))} disabled={pending || left > 0} className="btn-gloss h-[50px] shrink-0 cursor-pointer disabled:cursor-default disabled:opacity-60">
              {words.check}
            </button>
          }
          tone={error || outcome ? "bad" : "plain"}
          message={error || (outcome ? words.wrong.replace("{n}", formatNumber(outcome.wrong, lang)) : left > 0 ? words.left.replace("{n}", formatNumber(left, lang)) : "")}
          hint={error ? undefined : outcome?.hint}
        />
      )}
    </div>
  );
}
