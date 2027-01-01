"use client";

import type { ReactNode } from "react";

// What the small things to try in the syllabus are built from. They are part of the course, so
// their words are Bangla on both languages of the site, like the course itself.

const plain = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 1 });
export const bn = (v: number): string => plain.format(v);

/** A heading that says what to do, the thing itself, and a small line under it. */
export function Try({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div lang="bn" className="bg-white p-5 text-slate-950 tb:p-7">
      <p className="text-[15px] font-medium text-brand-700">নিজে করে দেখুন</p>
      <h5 className="mt-1 text-[21px] font-medium leading-snug tb:text-[24px]">{title}</h5>
      <div className="mt-5">{children}</div>
      {note ? <p className="mt-5 text-[15px] leading-normal text-slate-600">{note}</p> : null}
    </div>
  );
}

const CHIP = "min-h-11 cursor-pointer px-4 py-2 text-left text-[16px] font-medium leading-snug transition-colors disabled:cursor-default";
export const chip = (on: boolean) => `${CHIP} ${on ? "bg-brand-600 text-white" : "bg-paper text-slate-950 enabled:hover:bg-brand-100"}`;

/** One of several. */
export function Pick<T extends string>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: T | null; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)} className={chip(v === value)}>{text}</button>
      ))}
    </div>
  );
}

/** One horizontal bar with its name and figure; `share` runs from 0 to 1. */
export function Row({ label, shown, share, strong = true }: { label: string; shown: string; share: number; strong?: boolean }) {
  return (
    <li>
      <span className="flex justify-between gap-4 text-[16px] leading-snug">
        <span>{label}</span>
        <span className="whitespace-nowrap font-medium">{shown}</span>
      </span>
      <span aria-hidden="true" className="mt-1.5 block h-3 bg-paper">
        <span className={`block h-full transition-[width] duration-500 ${strong ? "bg-brand-600" : "bg-slate-400"}`} style={{ width: `${Math.max(1, share * 100)}%` }} />
      </span>
    </li>
  );
}

export const primary = "inline-flex min-h-12 cursor-pointer items-center justify-center bg-brand-600 px-5 text-[17px] font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-default disabled:bg-slate-300 disabled:text-slate-700";
export const quiet = "inline-flex min-h-11 cursor-pointer items-center px-1 text-[16px] font-medium text-brand-700 underline underline-offset-4";
