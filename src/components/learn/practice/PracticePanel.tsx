"use client";

import { OrderPractice } from "./OrderPractice";
import { SortPractice } from "./SortPractice";
import { WritePractice } from "./WritePractice";
import type { PracticeProps } from "./shared";
import type { PublicPractice } from "@/lib/practice";

export function PracticePanel({ practice, ...rest }: PracticeProps<PublicPractice>) {
  const { view } = practice;
  return (
    <section aria-labelledby="practice-title">
      <h2 id="practice-title" className="font-sans text-[22px] font-medium leading-snug">
        {practice.title}
      </h2>
      {view.kind === "ORDER" ? (
        <OrderPractice practice={{ ...practice, view }} {...rest} />
      ) : view.kind === "SORT" ? (
        <SortPractice practice={{ ...practice, view }} {...rest} />
      ) : (
        <WritePractice practice={{ ...practice, view }} {...rest} />
      )}
    </section>
  );
}
