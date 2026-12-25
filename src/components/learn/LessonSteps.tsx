"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { getPlayerTime } from "@/lib/player-clock";
import { goToTab } from "./LessonTabs";

type Labels = { needs: string; done: string; stepDone: string; minutes: string; seconds: string };
export type Step = { kind: "VIDEO" | "QUIZ" | "PRACTICE"; label: string; done: boolean; leftSec?: number };
/** Where the button beside the title goes, or what has to happen before it opens. */
export type NextStep = { href: string; label: string } | { locked: true; label: string; first: Step["kind"] | "FINISH"; message: string };

/**
 * Counts down what is left to watch while the video plays, between the page's own refreshes. Only a
 * display: the server decides (server/learning/completion.ts).
 */
function useWatchLeft(leftSec: number): number {
  const [state, setState] = useState({ from: leftSec, left: leftSec });
  if (state.from !== leftSec) setState({ from: leftSec, left: leftSec });
  const running = leftSec > 0;
  useEffect(() => {
    if (!running) return;
    let last = getPlayerTime();
    const timer = setInterval(() => {
      const now = getPlayerTime();
      const step = now !== null && last !== null ? now - last : 0;
      last = now;
      // More than a few seconds at once is a jump, not watching.
      if (step > 0 && step <= 3) setState((s) => ({ ...s, left: Math.max(1, s.left - step) }));
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);
  return state.left;
}

/** The lesson's title with the way on, and under it what is still missing before the lesson is done. */
export function LessonSteps({ title, completed, steps, next, lang, labels }: { title: string; completed: boolean; steps: Step[]; next: NextStep | null; lang: Lang; labels: Labels }) {
  const [asked, setAsked] = useState(false);
  const left = useWatchLeft(steps.find((s) => s.kind === "VIDEO")?.leftSec ?? 0);
  const locked = next && "locked" in next ? next : null;

  const showWhy = () => {
    setAsked(true);
    if (locked?.first === "VIDEO") window.scrollTo({ top: 0 });
    else if (locked?.first === "FINISH") document.getElementById("finish")?.scrollIntoView({ block: "center" });
    else if (locked) goToTab(locked.first.toLowerCase());
  };
  const detail = (s: Step) =>
    s.kind !== "VIDEO" || s.done ? "" : left > 60 ? labels.minutes.replace("{n}", formatNumber(Math.ceil(left / 60), lang)) : labels.seconds.replace("{n}", formatNumber(left, lang));

  return (
    <div>
      <div className="flex flex-col gap-5 tb:flex-row tb:items-center tb:justify-between">
        <h1 className="jost min-w-0 break-words text-[34px] font-medium! normal-case! leading-[1.2]! tb:text-[44px]">{title}</h1>
        {locked ? (
          <button type="button" onClick={showWhy} className="btn-ghost h-[52px] shrink-0 cursor-pointer">
            <Icon name="lock" className="h-4 w-4" />
            {locked.label}
          </button>
        ) : next && "href" in next ? (
          <Link href={next.href} prefetch={false} className="btn-gloss h-[52px] shrink-0">
            {next.label}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        ) : null}
      </div>
      {completed ? (
        <p className="mt-4 flex items-center gap-2 text-[16px] text-sky">
          <Icon name="check" className="h-4 w-4" />
          {labels.done}
        </p>
      ) : steps.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[16px] text-white/80">
          <span className="text-white/60">{labels.needs}:</span>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {steps.map((s) => (
              <li key={s.kind} className={`flex items-center gap-2 ${s.done ? "text-sky" : ""}`}>
                {s.done ? <Icon name="check" className="h-4 w-4" label={labels.stepDone} /> : <span aria-hidden="true" className="h-3.5 w-3.5 border-2 border-white/45" />}
                {s.label}
                {detail(s) ? <span className="text-white/60">({detail(s)})</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p aria-live="polite" className={asked && locked ? "mt-4 border-l-4 border-brand-500 bg-white/10 px-4 py-3 text-[16px]" : "sr-only"}>
        {asked && locked ? locked.message : ""}
      </p>
    </div>
  );
}
