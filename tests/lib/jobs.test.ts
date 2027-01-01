import { describe, expect, it } from "vitest";
import { JOBS } from "@/components/classes/jobs";

describe("the professions on the live-class home", () => {
  it("has the same eight in both languages, in the same order and shape", () => {
    expect(JOBS.bn).toHaveLength(8);
    expect(JOBS.en.map((j) => [j.result.kind, j.raw.length])).toEqual(JOBS.bn.map((j) => [j.result.kind, j.raw.length]));
  });

  it("keeps the study routine within the two hours a day it was asked for", () => {
    for (const lang of ["bn", "en"] as const) {
      const week = JOBS[lang].map((j) => j.result).find((r) => r.kind === "week");
      if (week?.kind !== "week") throw new Error("no week");
      const load = week.signs.map((_, d) => week.items.filter(([, days]) => days.includes(d)).length);
      expect(load).toEqual([2, 2, 2, 2, 2, 2, 1]);
    }
  });
});
