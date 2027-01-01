import { describe, expect, it } from "vitest";
import { AI_ORDER, AMOUNTS, CLIP_KEYS, JOB_KEYS, JOBS } from "@/components/classes/jobs/texts";

/** The same pieces in the same order, whatever the words. */
const shape = (v: unknown): unknown => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v === "string" ? "text" : v);

describe("the professions on the live-class home", () => {
  it("has the same seven in both languages, piece for piece", () => {
    expect(JOB_KEYS.map((k) => JOBS.bn[k].name)).toEqual(["শিক্ষার্থী", "চাকরিজীবী", "ভিডিও এডিটর", "সাংবাদিক", "ফ্রিল্যান্সার", "গবেষক", "উদ্যোক্তা"]);
    expect(Object.keys(JOBS.bn).sort()).toEqual([...JOB_KEYS].sort());
    expect(shape(JOBS.en)).toEqual(shape(JOBS.bn));
    expect(JOBS.en.journalist.rows.map((r) => r.id)).toEqual(JOBS.bn.journalist.rows.map((r) => r.id));
    expect(JOBS.en.office.rows.map((r) => r.id)).toEqual(JOBS.bn.office.rows.map((r) => r.id));
  });

  it("has a right answer and a line in the book for every question", () => {
    for (const { lines, questions } of [JOBS.bn.student, JOBS.en.student]) for (const q of questions) {
      expect(q.choices[q.right]).toBeTruthy();
      expect(lines[q.line]).toBeTruthy();
    }
  });

  it("misreads one receipt only, by the 800 taka it talks about", () => {
    const all = Object.values(AMOUNTS);
    expect(all.filter((a) => a.paper !== a.read)).toHaveLength(1);
    expect(all.reduce((s, a) => s + a.paper, 0)).toBe(2020);
    expect(all.reduce((s, a) => s + a.paper - a.read, 0)).toBe(800);
  });

  it("keeps the numbers that the lead texts promise", () => {
    for (const c of [JOBS.bn, JOBS.en]) {
      expect(c.journalist.rows.filter((r) => r.clue)).toHaveLength(5);
      const claims = c.researcher.claims;
      expect(claims.filter((x) => x.line === null)).toHaveLength(1);
      for (const x of claims) if (x.line !== null) expect(c.researcher.lines[x.line]).toBeTruthy();
      expect(c.editor.why).toHaveLength(AI_ORDER.length);
    }
    expect(CLIP_KEYS.length - AI_ORDER.length).toBe(2);
    expect(new Set(AI_ORDER).size).toBe(4);
  });
});
