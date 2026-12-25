import { describe, expect, it } from "vitest";
import { isCategory, isLevel, splitLines } from "@/lib/catalog-meta";
import { parseLessonText } from "@/lib/lesson-text";
import { checkPractice, parsePractice, shuffleFor, type PracticeContent } from "@/lib/practice";
import { FLAGSHIP } from "@/server/demo/content";
import { WORKSHEETS } from "@/server/demo/worksheets/files";
import { parseQuizText } from "@/server/learning/quiz-text";

// The approved plan of the course: title, minutes and what is placed on each lesson. Every lesson
// also has reading text, so TEXT may stand next to these.
const PLAN: [string, string, [string, number, string[]][]][] = [
  ["কমনসেন্স", "আগে ভিত্তি", [["এআই আসলে কী, আর কী না", 7, ["VIDEO", "TEXT"]], ["আপনি যা জানেন, এআই যা জানে না", 8, ["VIDEO", "QUIZ"]], ["এআই জোর দিয়ে ভুল বলে কেন", 9, ["VIDEO", "PRACTICE"]]]],
  ["ভাষা", "কথা বোঝা", [["পরের শব্দের আন্দাজ", 8, ["VIDEO", "QUIZ"]], ["একই কথা, তিনভাবে বলা", 9, ["VIDEO", "TEXT"]], ["অনুশীলন: ঝাপসা কথা পরিষ্কার করা", 12, ["PRACTICE"]]]],
  ["লজিক", "যুক্তি সাজানো", [["বড় কাজ, ছোট ধাপ", 8, ["VIDEO", "TEXT"]], ["আগে কী, পরে কী", 9, ["VIDEO", "PRACTICE"]], ["অনুশীলন: একটা রিপোর্ট ভাঙা", 14, ["PRACTICE", "FILE"]]]],
  ["রেস্পন্স", "উত্তর গড়া", [["একই প্রশ্নে উত্তর বদলায় কেন", 7, ["VIDEO", "QUIZ"]], ["উদাহরণ দেখিয়ে চাওয়া", 9, ["VIDEO", "TEXT"]], ["অনুশীলন: একই প্রশ্ন, ভালো উত্তর", 12, ["PRACTICE"]]]],
  ["এআইয়ের চিন্তার ধরন", "মডেল যেভাবে ভাবে", [["কথার কতটা মনে রাখে", 8, ["VIDEO", "QUIZ"]], ["কোনটা এআইয়ের কাজ, কোনটা আপনার", 10, ["VIDEO", "TEXT"]], ["অনুশীলন: নিজের কাজ ভাগ করা", 13, ["PRACTICE", "FILE"]]]],
  ["প্রম্পট", "ঠিক প্রশ্ন করা", [["চারটা কথা যা বলতেই হবে", 9, ["VIDEO", "PRACTICE"]], ["এআইকে আগে প্রশ্ন করতে বলুন", 8, ["VIDEO", "TEXT"]], ["অনুশীলন: একটা কঠিন ইমেইল", 12, ["PRACTICE"]]]],
  ["যাচাই", "ভুল ধরা", [["তথ্য মেলানোর তিন ধাপ", 9, ["VIDEO", "QUIZ"]], ["কোন তথ্য কখনো দেবেন না", 7, ["VIDEO", "TEXT"]], ["অনুশীলন: লুকানো ভুল খুঁজুন", 14, ["PRACTICE"]]]],
  ["এআই টুলস", "কাজে লাগানো", [["যেকোনো নতুন টুল দশ মিনিটে চেনা", 10, ["VIDEO", "TEXT"]], ["নিজের পেশার প্রম্পট খাতা", 12, ["PRACTICE", "FILE"]], ["শেষ প্রজেক্ট ও লাইভ আলোচনা", 45, ["LIVE", "PRACTICE"]]]],
];

const lessons = FLAGSHIP.modules.flatMap((m) => m.lessons);
const named = lessons.map((l) => [l.title, l] as const);
/** Every string in the course: what students, visitors and the owner read. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}
const { slug: _slug, category: _category, level: _level, ...visible } = FLAGSHIP;
const texts = strings({
  ...visible,
  modules: FLAGSHIP.modules.map((m) => ({
    ...m,
    lessons: m.lessons.map((l) => ({ ...l, blocks: [], practice: l.practice && { ...l.practice, kind: "" }, file: l.file && { title: l.file.title, fileName: l.file.fileName.replace(/\.pdf$/, "") } })),
  })),
});
const words = (body: string) => body.split(/\s+/).filter((w) => /[\u0980-\u09ff]/.test(w)).length;
const practiceOnly = (blocks: readonly string[]) => !blocks.includes("VIDEO") && !blocks.includes("LIVE");

describe("the flagship course", () => {
  it("follows the approved plan", () => {
    const built = FLAGSHIP.modules.map((m) => [m.title, m.subtitle, m.lessons.map((l) => [l.title, l.minutes, l.blocks.filter((b) => b !== "TEXT")])]);
    expect(built).toEqual(PLAN.map(([t, s, ls]) => [t, s, ls.map(([lt, min, kinds]) => [lt, min, kinds.filter((k) => k !== "TEXT")])]));
    expect(lessons).toHaveLength(24);
    expect(new Set(lessons.map((l) => l.title)).size).toBe(24);
  });

  it("has valid course facts", () => {
    expect(isCategory(FLAGSHIP.category) && isLevel(FLAGSHIP.level)).toBe(true);
    expect(FLAGSHIP.summary.length).toBeLessThanOrEqual(500);
    // The catalog shows at most 12 lines of each list.
    for (const list of [FLAGSHIP.outcomes, FLAGSHIP.requirements]) expect(splitLines(list.join("\n"))).toEqual(list);
  });

  it.each(named)("%s: every placed block is filled, every content is placed", (_, l) => {
    const content = { TEXT: l.body.trim() !== "", QUIZ: !!l.quiz, PRACTICE: !!l.practice, FILE: !!l.file };
    expect(new Set(l.blocks).size).toBe(l.blocks.length);
    for (const [kind, filled] of Object.entries(content)) expect(l.blocks.includes(kind as keyof typeof content), kind).toBe(filled);
  });

  it.each(named)("%s: reading text", (_, l) => {
    const nodes = parseLessonText(l.body);
    const n = words(l.body);
    const short = practiceOnly(l.blocks);
    expect(l.description.length).toBeGreaterThan(40);
    expect(n).toBeGreaterThanOrEqual(short ? 180 : 350);
    expect(n).toBeLessThanOrEqual(720);
    expect(nodes.filter((x) => x.type === "key")).toHaveLength(1);
    // A weak and a strong prompt next to each other, except where the lesson is one long practice.
    if (!short) expect(nodes.filter((x) => x.type === "prompt").length).toBeGreaterThanOrEqual(2);
    if (l.blocks.includes("VIDEO")) expect(l.body).toContain("## নিজে করে দেখুন");
    // The text stands on its own: the videos are not recorded yet.
    expect(l.body).not.toMatch(/ভিডিও/);
  });

  it("quizzes test understanding, and the right answer moves around", () => {
    const quizzes = lessons.filter((l) => l.quiz).map((l) => parseQuizText(l.quiz!));
    const all = quizzes.flatMap((q) => {
      expect(q).not.toBeNull();
      expect(q!.length).toBeGreaterThanOrEqual(4);
      expect(q!.length).toBeLessThanOrEqual(5);
      expect(new Set(q!.map((x) => x.correctIndex)).size).toBeGreaterThanOrEqual(3);
      return q!;
    });
    let longest = 0;
    for (const q of all) {
      expect(q.options, q.text).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.explanation, q.text).toBeTruthy();
      expect(q.options.join(" ")).not.toMatch(/(সবগুলো|সব কটি|কোনোটিই না|উপরের সব)/);
      if (q.options.every((o, i) => i === q.correctIndex || o.length < q.options[q.correctIndex]!.length)) longest++;
    }
    for (const i of [0, 1, 2, 3]) {
      const share = all.filter((q) => q.correctIndex === i).length / all.length;
      expect(share, `option ${i + 1}`).toBeGreaterThan(0.1);
      expect(share, `option ${i + 1}`).toBeLessThan(0.45);
    }
    expect(longest / all.length).toBeLessThan(0.35);
  });

  const practices = lessons.filter((l) => l.practice).map((l) => [l.title, l.practice!] as const);
  it.each(practices)("%s: the practice is valid and can be solved", (_, p) => {
    const parsed = parsePractice(p.kind, p.data) as PracticeContent;
    expect(parsed).toEqual({ kind: p.kind, data: p.data });
    expect(p.title.length).toBeLessThanOrEqual(120);
    expect(p.hint.length).toBeGreaterThan(20);
    for (const seed of ["student-a", "student-b", "student-c"]) {
      if (parsed.kind === "WRITE") {
        const checked = parsed.data.checklist.map((_, i) => i);
        // The finished example would pass its own task.
        expect(checkPractice(parsed, seed, { text: parsed.data.sample, checked })).toEqual({ passed: true, wrong: 0, sample: parsed.data.sample });
        expect(checkPractice(parsed, seed, { text: "ছোট", checked })?.passed).toBe(false);
      } else {
        const shown = shuffleFor(seed, parsed.data.items.length);
        const right = parsed.kind === "SORT" ? shown.map((i) => parsed.data.items[i]!.group) : shown.map((_, place) => shown.indexOf(place));
        expect(checkPractice(parsed, seed, right)).toMatchObject({ passed: true, wrong: 0 });
        expect(checkPractice(parsed, seed, [...right].reverse())?.passed).toBe(false);
      }
    }
    if (parsed.kind === "SORT") {
      expect(new Set(parsed.data.items.map((i) => i.group)).size).toBe(parsed.data.groups.length);
      for (const i of parsed.data.items) {
        expect(i.why, i.text).not.toBe("");
        expect(p.hint).not.toContain(i.text);
      }
    }
    if (parsed.kind === "ORDER") expect(new Set(parsed.data.items).size).toBe(parsed.data.items.length);
  });

  it("uses all three kinds of practice", () => {
    expect(new Set(practices.map(([, p]) => p.kind))).toEqual(new Set(["ORDER", "SORT", "WRITE"]));
  });

  it("the worksheets are PDF files under 300 KB", () => {
    const used = lessons.flatMap((l) => (l.file ? [l.file] : []));
    expect(used.map((f) => f.worksheet).sort()).toEqual(Object.keys(WORKSHEETS).sort());
    expect(new Set(used.map((f) => f.fileName)).size).toBe(used.length);
    for (const f of used) {
      const pdf = Buffer.from(WORKSHEETS[f.worksheet], "base64");
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      expect(pdf.length).toBeLessThan(300 * 1024);
      expect(f.fileName).toMatch(/\.pdf$/);
    }
  });

  it("is written in Bangla: no dashes, no Latin letters or digits, no product names", () => {
    for (const t of texts) {
      expect(t).not.toMatch(/[\u2012-\u2015]/);
      expect(t).not.toMatch(/[A-Za-z0-9]/);
      expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(t).not.toMatch(/চ্যাটজিপিটি|জিপিটি|জেমিনি|ক্লড|কোপাইলট|ডিপসিক|পারপ্লেক্সিটি|গুগল|ফেসবুক|হোয়াটসঅ্যাপ|ইউটিউব|মাইক্রোসফট|ক্যানভা/);
      // Common slips: the wrong dari, doubled spaces, space before punctuation.
      expect(t).not.toMatch(/\| ?\||[^\n] {2,}|\s[।,?!]/);
    }
  });
});
