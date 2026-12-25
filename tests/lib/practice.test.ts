import { describe, expect, it } from "vitest";
import { checkPractice, parsePractice, publicPractice, shuffleFor, type PracticeContent } from "@/lib/practice";

const order: PracticeContent = { kind: "ORDER", data: { items: ["ক", "খ", "গ", "ঘ"] } };
const sort: PracticeContent = {
  kind: "SORT",
  data: { groups: ["এআই", "আপনি"], items: [{ text: "খসড়া লেখা", group: 0, why: "দ্রুত পারে" }, { text: "সিদ্ধান্ত নেওয়া", group: 1, why: "দায় আপনার" }, { text: "সারাংশ", group: 0, why: "" }] },
};
const write: PracticeContent = { kind: "WRITE", data: { task: "একটা প্রম্পট লিখুন", checklist: ["ভূমিকা", "কাজ"], minChars: 10, sample: "নমুনা উত্তর" } };

describe("shuffleFor", () => {
  it("is a stable permutation and never the identity", () => {
    for (let i = 0; i < 200; i++) {
      const s = shuffleFor(`seed-${i}`, 2 + (i % 8));
      expect([...s].sort((a, b) => a - b)).toEqual(s.map((_, k) => k));
      expect(s.some((v, k) => v !== k)).toBe(true);
      expect(shuffleFor(`seed-${i}`, 2 + (i % 8))).toEqual(s);
    }
  });
});

describe("parsePractice", () => {
  it("accepts the three kinds and rejects anything else", () => {
    for (const p of [order, sort, write]) expect(parsePractice(p.kind, p.data)).toEqual(p);
    expect(parsePractice("ORDER", { items: ["একা"] })).toBeNull();
    expect(parsePractice("SORT", { groups: ["ক", "খ"], items: [{ text: "x", group: 2 }, { text: "y", group: 0 }] })).toBeNull();
    expect(parsePractice("OTHER", {})).toBeNull();
    expect(parsePractice("WRITE", null)).toBeNull();
  });
});

describe("publicPractice", () => {
  it("never carries an answer", () => {
    expect(publicPractice(order, "s")).toEqual({ kind: "ORDER", items: expect.arrayContaining(order.data.items) });
    expect(JSON.stringify(publicPractice(sort, "s"))).not.toMatch(/why|group"|দায় আপনার/);
    expect(JSON.stringify(publicPractice(write, "s"))).not.toContain("নমুনা উত্তর");
  });
});

describe("checkPractice", () => {
  it("ORDER: passes only in the right order", () => {
    const shown = publicPractice(order, "s") as { items: string[] };
    const right = order.data.items.map((x) => shown.items.indexOf(x));
    expect(checkPractice(order, "s", right)).toEqual({ passed: true, wrong: 0 });
    expect(checkPractice(order, "s", [0, 1, 2, 3])).toMatchObject({ passed: false });
    for (const bad of [[0, 0, 1, 2], [0, 1, 2], [0, 1, 2, 9], "x", null]) expect(checkPractice(order, "s", bad)).toBeNull();
  });
  it("SORT: explains only after passing", () => {
    const shown = publicPractice(sort, "s") as { items: string[] };
    const right = shown.items.map((x) => sort.data.items.find((i) => i.text === x)!.group);
    const ok = checkPractice(sort, "s", right)!;
    expect(ok.passed).toBe(true);
    expect(ok.why![shown.items.indexOf("সিদ্ধান্ত নেওয়া")]).toBe("দায় আপনার");
    expect(checkPractice(sort, "s", right.map((g) => 1 - g))).toEqual({ passed: false, wrong: 3 });
    expect(checkPractice(sort, "s", [0, 1, 2])).toBeNull();
  });
  it("WRITE: needs enough text and every point ticked", () => {
    expect(checkPractice(write, "s", { text: "আমি হিসাব বিভাগের একজন কর্মী", checked: [0, 1] })).toEqual({ passed: true, wrong: 0, sample: "নমুনা উত্তর" });
    expect(checkPractice(write, "s", { text: "আমি হিসাব বিভাগের একজন কর্মী", checked: [0] })).toEqual({ passed: false, wrong: 1 });
    expect(checkPractice(write, "s", { text: "ছোট", checked: [0, 1] })).toEqual({ passed: false, wrong: 0 });
    expect(checkPractice(write, "s", { text: 5, checked: [] })).toBeNull();
  });
});
