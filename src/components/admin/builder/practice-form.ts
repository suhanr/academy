import { parsePractice, type PracticeContent, type PracticeKindKey } from "@/lib/practice";
import type { ContentInput, PracticeData } from "@/server/builder/content";

// The practice as the trainer is typing it. Every kind keeps its own fields, so trying another
// kind and coming back loses nothing.

export type SortRow = { text: string; group: number; why: string };
export type PracticeForm = {
  kind: PracticeKindKey | null;
  title: string;
  hint: string;
  order: string[];
  groups: string[];
  items: SortRow[];
  task: string;
  checklist: string[];
  minChars: number | null;
  sample: string;
};
export type PracticeProblem = "title" | "order" | "groups" | "items" | "task" | "checklist";

const blank: PracticeForm = {
  kind: null, title: "", hint: "", order: ["", "", ""],
  groups: ["", ""], items: [0, 1, 0].map((group) => ({ text: "", group, why: "" })),
  task: "", checklist: ["", ""], minChars: 50, sample: "",
};

export function practiceForm(p: PracticeData | null): PracticeForm {
  if (!p) return blank;
  const form = { ...blank, kind: p.content.kind, title: p.title, hint: p.hint };
  if (p.content.kind === "ORDER") return { ...form, order: p.content.data.items };
  if (p.content.kind === "SORT") return { ...form, groups: p.content.data.groups, items: p.content.data.items };
  const { task, checklist, minChars, sample } = p.content.data;
  return { ...form, task, checklist, minChars, sample };
}

const filled = (list: string[]) => list.map((x) => x.trim()).filter(Boolean);

/** The first thing that is missing, or null when the practice can be stored. */
export function practiceProblem(f: PracticeForm): PracticeProblem | null {
  if (!f.title.trim()) return "title";
  if (f.kind === "ORDER") return filled(f.order).length < 2 ? "order" : null;
  if (f.kind === "SORT") return filled(f.groups).length < f.groups.length ? "groups" : f.items.filter((i) => i.text.trim()).length < 2 ? "items" : null;
  if (!f.task.trim()) return "task";
  return filled(f.checklist).length < 1 ? "checklist" : null;
}

export function contentOf(f: PracticeForm): PracticeContent | null {
  if (f.kind === "ORDER") return parsePractice("ORDER", { items: filled(f.order) });
  if (f.kind === "SORT") return parsePractice("SORT", { groups: filled(f.groups), items: f.items.filter((i) => i.text.trim()) });
  if (f.kind === "WRITE") return parsePractice("WRITE", { task: f.task, checklist: filled(f.checklist), minChars: f.minChars ?? 10, sample: f.sample });
  return null;
}

export function practiceInput(f: PracticeForm): ContentInput | null {
  const content = practiceProblem(f) ? null : contentOf(f);
  return content && { kind: "PRACTICE", data: { title: f.title.trim(), hint: f.hint.trim(), content } };
}
