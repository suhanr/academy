"use client";

import { useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Grip, move, useDnd } from "@/components/ui/dnd";
import { formatNumber } from "@/lib/format";
import type { PublicPractice } from "@/lib/practice";
import { Passed, TryRow, useTry, type PracticeProps } from "./shared";

type View = Extract<PublicPractice, { kind: "ORDER" }>;

/** Put the lines in the right order: by dragging, with the arrow keys on the handle, or with the arrow buttons. */
export function OrderPractice({ practice, submit, words, after, errors, lang }: PracticeProps<View>) {
  const { items } = practice.view;
  const [order, setOrder] = useState<number[]>(() => (Array.isArray(practice.last?.answer) ? practice.last.answer : items.map((_, i) => i)));
  const [said, setSaid] = useState("");
  const { outcome, error, pending, send, clear } = useTry(submit, errors, practice.last && { ...practice.last.result, completed: false });
  const passed = outcome?.passed ?? false;
  // Long lines need the full width of a phone, so there the arrows go under the text.
  const long = items.some((x) => x.length > 45);

  const change = (item: number, to: number) => {
    const next = move(order, order.indexOf(item), to);
    setOrder(next);
    clear();
    setSaid(words.movedTo.replace("{item}", items[item]!).replace("{n}", formatNumber(next.indexOf(item) + 1, lang)));
  };
  /** One step up (-1) or down (1). The row moves in the page, so its button gets the focus back. */
  const step = (item: number, by: -1 | 1, button: HTMLElement) => {
    const at = order.indexOf(item);
    if (order[at + by] === undefined) return;
    change(item, by > 0 ? at + 2 : at - 1);
    requestAnimationFrame(() => button.focus());
  };
  const onKey = (item: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    step(item, e.key === "ArrowUp" ? -1 : 1, e.currentTarget);
  };
  const { start, drag, over, ghost } = useDnd((d, to) => change(Number(d.id), to.index));
  const stepButton = "grid w-11 shrink-0 cursor-pointer place-items-center text-slate-500 hover:bg-brand-50 hover:text-brand-600 aria-disabled:cursor-default aria-disabled:text-slate-300 aria-disabled:hover:bg-transparent";

  return (
    <div>
      {ghost}
      {passed ? null : <p className="mt-2 text-[16px] text-slate-600">{words.orderHelp}</p>}
      <ol data-list="order" data-accepts={passed ? undefined : "step"} className="mt-5 space-y-2">
        {order.map((item, i) => (
          <li key={item} data-row="step" className={`relative flex min-h-14 items-stretch bg-white ${drag?.id === String(item) ? "opacity-40" : ""}`}>
            {over?.index === i ? <span className="absolute inset-x-0 -top-[5px] h-[3px] bg-brand-600" /> : null}
            {over?.index === order.length && i === order.length - 1 ? <span className="absolute inset-x-0 -bottom-[5px] h-[3px] bg-brand-600" /> : null}
            {passed ? null : <Grip label={`${items[item]}: ${words.drag}`} onPointerDown={start({ kind: "step", id: String(item), label: items[item]! })} onKeyDown={onKey(item)} />}
            <div className={`flex min-w-0 flex-1 ${long && !passed ? "flex-col tb:flex-row" : ""}`}>
              <span className={`flex min-w-0 flex-1 items-center gap-3 py-2 text-[17px] leading-snug tb:gap-4 ${passed ? "px-4" : "pr-2"}`}>
                <b className="w-5 shrink-0 font-semibold text-brand-600">{formatNumber(i + 1, lang)}</b>
                <span className="min-w-0 break-words">{items[item]}</span>
              </span>
              {passed ? null : (
                <span className={`flex shrink-0 ${long ? "min-h-11 self-end tb:self-stretch" : ""}`}>
                  <button type="button" aria-label={`${items[item]}: ${words.up}`} aria-disabled={i === 0} onClick={(e) => step(item, -1, e.currentTarget)} className={stepButton}>
                    <Icon name="chevronDown" className="h-5 w-5 rotate-180" />
                  </button>
                  <button type="button" aria-label={`${items[item]}: ${words.down}`} aria-disabled={i === order.length - 1} onClick={(e) => step(item, 1, e.currentTarget)} className={stepButton}>
                    <Icon name="chevronDown" className="h-5 w-5" />
                  </button>
                </span>
              )}
            </div>
            {passed ? (
              <span className="grid w-12 shrink-0 place-items-center text-brand-600 transition duration-500 starting:-translate-x-2 starting:opacity-0" style={{ transitionDelay: `${i * 90}ms` }}>
                <Icon name="check" className="h-5 w-5" />
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {passed ? (
        <Passed title={words.right} after={after} again={words.again} onAgain={() => { clear(); setOrder(items.map((_, i) => i)); }} />
      ) : (
        <TryRow
          button={
            <button type="button" onClick={() => send(order)} disabled={pending} className="btn-gloss h-[50px] shrink-0 cursor-pointer disabled:opacity-60">
              {words.check}
            </button>
          }
          tone={error || outcome ? "bad" : "plain"}
          message={error || (outcome ? words.wrong.replace("{n}", formatNumber(outcome.wrong, lang)) : "")}
          hint={error ? undefined : outcome?.hint}
        />
      )}
    </div>
  );
}
