import { describe, expect, it } from "vitest";
import { graphForCourse } from "@/components/art/graph-labels";
import type { GraphLabels } from "@/components/art/ThinkingGraph";
import { LAB_CASES, LAB_PARTS, labAnswer } from "@/components/home/lab-cases";
import { splitLead } from "@/components/home/story";
import { bn } from "@/lib/i18n/bn";
import { en } from "@/lib/i18n/en";

describe("splitLead", () => {
  it("keeps three sentences in the hero and hands every other one to the belief section", () => {
    for (const lead of [bn["home.hero.lead"], en["home.hero.lead"]]) {
      const { hero, rest } = splitLead(lead);
      expect(hero).toHaveLength(3);
      expect(rest).not.toMatch(/[{}]/);
      // Nothing is lost and nothing is said twice.
      const words = (x: string) => x.replace(/[{}]/g, "").split(/\s+/).filter(Boolean).sort();
      expect(words(`${hero.join(" ")} ${rest}`)).toEqual(words(lead));
    }
  });

  it("leaves a short lead whole", () => {
    expect(splitLead("এক। দুই।")).toEqual({ hero: ["এক।", "দুই।"], rest: "" });
  });
});

describe("graphForCourse", () => {
  const labels = Object.fromEntries(
    ["base", "lang", "logic", "resp", "mid", "prompt", "verify", "tools"].flatMap((k) => [[k, k], [`${k}Sub`, `${k} sub`]]),
  ) as unknown as GraphLabels;
  const eight = Array.from({ length: 8 }, (_, i) => ({ title: `M${i + 1}`, subtitle: `S${i + 1}` }));

  it("names the boxes after eight modules, in course order", () => {
    const g = graphForCourse(labels, eight);
    expect([g.base, g.lang, g.logic, g.resp, g.mid, g.prompt, g.verify, g.tools]).toEqual(eight.map((m) => m.title));
    expect(g.toolsSub).toBe("S8");
  });

  it("keeps its own words for any other course", () => {
    expect(graphForCourse(labels, eight.slice(1))).toBe(labels);
    expect(graphForCourse(labels, [])).toBe(labels);
    expect(graphForCourse(labels, [{ title: "a name much too long for one small box", subtitle: "" }, ...eight.slice(1)])).toBe(labels);
  });
});

describe("the lab", () => {
  it("has the same cases in both languages, the Bangla ones in Bangla", () => {
    expect(LAB_CASES.bn).toHaveLength(LAB_CASES.en.length);
    LAB_CASES.bn.forEach((c, i) => {
      const other = LAB_CASES.en[i];
      expect(c.items).toHaveLength(other.items.length);
      for (const text of [c.tab, c.ask, ...Object.values(c.parts), ...c.lead, ...c.general, ...c.items.flat()]) expect(text).toMatch(/[ঀ-৿]/);
      for (const text of [other.tab, other.ask, ...Object.values(other.parts), ...other.lead, ...other.general, ...other.items.flat()]) expect(text).not.toMatch(/[ঀ-৿]/);
    });
  });

  it("changes the answer with every part that is added", () => {
    for (const c of [...LAB_CASES.bn, ...LAB_CASES.en]) {
      const seen = new Set<string>();
      const on: Partial<Record<(typeof LAB_PARTS)[number], boolean>> = {};
      seen.add(JSON.stringify(labAnswer(c, on)));
      for (const p of LAB_PARTS) {
        on[p] = true;
        seen.add(JSON.stringify(labAnswer(c, on)));
      }
      expect(seen.size).toBe(LAB_PARTS.length + 1);
    }
  });

  it("answers with one line per point once the task and the format are known", () => {
    const c = LAB_CASES.bn[0];
    expect(labAnswer(c, { role: true, ctx: true, task: true, fmt: true })).toEqual({ lead: c.lead[1], list: true, lines: c.items.map((i) => [i[0], i[2]]) });
  });
});
