import { z } from "zod";

// The course builder checks exercises in the browser, where the site's content security policy
// forbids building code from text. Without this zod tries it once and the browser reports a violation.
if (typeof window !== "undefined") z.config({ jitless: true });

// The three kinds of practice. The stored data holds the answers, so only `publicPractice` may
// reach the browser. Checking happens on the server, against the same shuffle the student saw.

const line = z.string().trim().min(1).max(300);

const orderData = z.object({ items: z.array(line).min(2).max(10) }).strict();
const sortData = z
  .object({
    groups: z.array(line).min(2).max(4),
    items: z.array(z.object({ text: line, group: z.number().int().min(0), why: z.string().trim().max(400).default("") }).strict()).min(2).max(14),
  })
  .strict()
  .refine((d) => d.items.every((i) => i.group < d.groups.length), "group");
const writeData = z
  .object({
    // What to write about, the points the student ticks off, and a finished example shown afterwards.
    task: z.string().trim().min(1).max(2000),
    checklist: z.array(line).min(1).max(8),
    minChars: z.number().int().min(10).max(2000),
    sample: z.string().trim().max(3000).default(""),
  })
  .strict();

export const PRACTICE_KINDS = ["ORDER", "SORT", "WRITE"] as const;
export type PracticeKindKey = (typeof PRACTICE_KINDS)[number];
/** ORDER: `items` in the right order. SORT: put every item in its group. WRITE: write, then self-check. */
export type OrderData = z.infer<typeof orderData>;
export type SortData = z.infer<typeof sortData>;
export type WriteData = z.infer<typeof writeData>;
export type PracticeContent = { kind: "ORDER"; data: OrderData } | { kind: "SORT"; data: SortData } | { kind: "WRITE"; data: WriteData };

/** Validates stored or submitted data for a kind; null when it does not fit. */
export function parsePractice(kind: unknown, data: unknown): PracticeContent | null {
  if (kind === "ORDER") {
    const r = orderData.safeParse(data);
    return r.success ? { kind, data: r.data } : null;
  }
  if (kind === "SORT") {
    const r = sortData.safeParse(data);
    return r.success ? { kind, data: r.data } : null;
  }
  if (kind === "WRITE") {
    const r = writeData.safeParse(data);
    return r.success ? { kind, data: r.data } : null;
  }
  return null;
}

/** A stable shuffle of 0..n-1 for a seed, never the identity (n >= 2): out[shown] = original index. */
export function shuffleFor(seed: string, n: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  if (n >= 2 && out.every((v, i) => v === i)) out.push(out.shift()!);
  return out;
}

export type PublicPractice =
  | { kind: "ORDER"; items: string[] }
  | { kind: "SORT"; groups: string[]; items: string[] }
  | { kind: "WRITE"; task: string; checklist: string[]; minChars: number };

/** What the browser may see: shuffled items, no answers. */
export function publicPractice(p: PracticeContent, seed: string): PublicPractice {
  if (p.kind === "ORDER") return { kind: "ORDER", items: shuffleFor(seed, p.data.items.length).map((i) => p.data.items[i]!) };
  if (p.kind === "SORT") return { kind: "SORT", groups: p.data.groups, items: shuffleFor(seed, p.data.items.length).map((i) => p.data.items[i]!.text) };
  return { kind: "WRITE", task: p.data.task, checklist: p.data.checklist, minChars: p.data.minChars };
}

/**
 * ORDER: the shown indexes in the order the student put them. SORT: the group chosen for each
 * shown item. WRITE: the text and the ticked checklist indexes.
 */
export type PracticeAnswer = number[] | { text: string; checked: number[] };
/** `why` (SORT, only when passed) follows the shown order; `sample` (WRITE) only when passed. */
export type PracticeResult = { passed: boolean; wrong: number; why?: string[]; sample?: string };

const indexes = (v: unknown, n: number, max: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every((x) => Number.isInteger(x) && x >= 0 && x < max);

/** Checks an answer; null when it is malformed. */
export function checkPractice(p: PracticeContent, seed: string, answer: unknown): PracticeResult | null {
  if (p.kind === "WRITE") {
    const a = answer as { text?: unknown; checked?: unknown } | null;
    if (!a || typeof a !== "object" || typeof a.text !== "string" || a.text.length > 10_000 || !Array.isArray(a.checked)) return null;
    const checked = new Set(a.checked);
    const missing = p.data.checklist.filter((_, i) => !checked.has(i)).length;
    const passed = [...a.text.trim()].length >= p.data.minChars && missing === 0;
    return { passed, wrong: missing, ...(passed && p.data.sample ? { sample: p.data.sample } : {}) };
  }
  const n = p.data.items.length;
  const shown = shuffleFor(seed, n);
  if (p.kind === "ORDER") {
    if (!indexes(answer, n, n) || new Set(answer).size !== n) return null;
    // Compare texts, not indexes, so two identical lines are interchangeable.
    const wrong = answer.filter((s, place) => p.data.items[shown[s]!] !== p.data.items[place]).length;
    return { passed: wrong === 0, wrong };
  }
  if (!indexes(answer, n, p.data.groups.length)) return null;
  const wrong = answer.filter((g, s) => p.data.items[shown[s]!]!.group !== g).length;
  return { passed: wrong === 0, wrong, ...(wrong === 0 ? { why: shown.map((i) => p.data.items[i]!.why) } : {}) };
}
