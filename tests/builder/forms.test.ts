import { describe, expect, it } from "vitest";
import { practiceForm, practiceInput, practiceProblem } from "@/components/admin/builder/practice-form";
import { blankRow, problemOf, quizForm, quizInput, readPasted } from "@/components/admin/builder/quiz-form";
import { contentSchema, type PracticeData, type QuizData } from "@/server/builder/content";

const quiz: QuizData = { passPercent: 70, timeLimitMin: 5, negativePercent: 25, questions: [{ text: "Q", options: ["a", "b"], correctIndex: 1, explanation: "why" }] };

describe("quiz form", () => {
  it("gives back exactly what was stored, so opening a quiz changes nothing", () => {
    expect(quizInput(quizForm(quiz))).toEqual({ kind: "QUIZ", data: quiz });
  });
  it("waits while a question is half done and says what is missing", () => {
    const row = { ...blankRow(), options: ["", "", ""] };
    expect(problemOf(row)).toBeNull();
    expect(problemOf({ ...row, options: ["x", "", ""] })).toBe("text");
    expect(problemOf({ ...row, text: "Q", options: ["x", " ", ""] })).toBe("options");
    expect(problemOf({ ...row, text: "Q", options: ["x", "y", ""] })).toBe("correct");
    // The picked option was emptied afterwards.
    expect(problemOf({ ...row, text: "Q", options: ["x", "y", ""], correct: 2 })).toBe("correct");
    expect(quizInput({ ...quizForm(quiz), rows: [...quizForm(quiz).rows, { ...row, text: "Q" }] })).toBeNull();
    expect(quizInput(quizForm(null))).toBeNull();
  });
  it("leaves out empty options and untouched questions and keeps the right answer right", () => {
    const form = quizForm(null);
    const input = quizInput({ ...form, rows: [{ ...blankRow(), text: " Q ", options: ["", "no", " ", "yes"], correct: 3 }, blankRow()] });
    expect(input).toMatchObject({ data: { passPercent: 60, timeLimitMin: null, negativePercent: 0, questions: [{ text: "Q", options: ["no", "yes"], correctIndex: 1 }] } });
    expect(contentSchema.safeParse(input).success).toBe(true);
  });
  it("reads pasted questions and names the first one it cannot read", () => {
    const good = "2+2?\n- 3\n* 4\n\nSky?\n* blue\n- red\n# look up";
    expect(readPasted(good)).toMatchObject({ rows: [{ text: "2+2?", correct: 1 }, { text: "Sky?", correct: 0, explanation: "look up" }] });
    expect(readPasted(`${good}\n\nNo answer?\n- a\n- b`)).toEqual({ bad: 3 });
    expect(readPasted("  ")).toEqual({ bad: 1 });
  });
});

describe("practice form", () => {
  const all: PracticeData[] = [
    { title: "T", hint: "H", content: { kind: "ORDER", data: { items: ["a", "b"] } } },
    { title: "T", hint: "", content: { kind: "SORT", data: { groups: ["g", "h"], items: [{ text: "a", group: 1, why: "" }, { text: "b", group: 0, why: "w" }] } } },
    { title: "T", hint: "", content: { kind: "WRITE", data: { task: "Do", checklist: ["c"], minChars: 20, sample: "" } } },
  ];
  it.each(all)("gives back what was stored ($content.kind)", (p) => {
    expect(practiceInput(practiceForm(p))).toEqual({ kind: "PRACTICE", data: p });
  });
  it("says what is missing, first things first", () => {
    const f = { ...practiceForm(null), kind: "SORT" as const };
    expect(practiceProblem(f)).toBe("title");
    expect(practiceProblem({ ...f, title: "T" })).toBe("groups");
    expect(practiceProblem({ ...f, title: "T", groups: ["a", "b"] })).toBe("items");
    expect(practiceProblem({ ...f, title: "T", kind: "ORDER" })).toBe("order");
    expect(practiceProblem({ ...f, title: "T", kind: "WRITE" })).toBe("task");
    expect(practiceProblem({ ...f, title: "T", kind: "WRITE", task: "x" })).toBe("checklist");
    expect(practiceInput(f)).toBeNull();
  });
});
