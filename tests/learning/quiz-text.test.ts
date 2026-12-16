import { describe, expect, it } from "vitest";
import { formatQuizText, parseQuizText } from "@/server/learning/quiz-text";

const SAMPLE = `What is 2 + 2?
- 3
* 4
- 5
# Two plus two is four.

Pick the fruit
* Mango
- Chair`;

describe("parseQuizText", () => {
  it("parses questions, the single right answer and the explanation", () => {
    const q = parseQuizText(SAMPLE);
    expect(q).toEqual([
      { text: "What is 2 + 2?", options: ["3", "4", "5"], correctIndex: 1, explanation: "Two plus two is four." },
      { text: "Pick the fruit", options: ["Mango", "Chair"], correctIndex: 0 },
    ]);
  });

  it("round-trips through formatQuizText", () => {
    expect(parseQuizText(formatQuizText(parseQuizText(SAMPLE)!))).toEqual(parseQuizText(SAMPLE));
  });

  it("accepts Windows line endings and Bangla text", () => {
    const q = parseQuizText("২ + ২ কত?\r\n- ৩\r\n* ৪");
    expect(q).toEqual([{ text: "২ + ২ কত?", options: ["৩", "৪"], correctIndex: 1 }]);
  });

  it.each([
    ["empty", ""],
    ["no right answer", "Q?\n- a\n- b"],
    ["two right answers", "Q?\n* a\n* b"],
    ["one option only", "Q?\n* a"],
    ["no question text", "* a\n- b"],
    ["text after options", "Q?\n* a\n- b\nmore text"],
    ["empty option", "Q?\n* a\n- "],
    ["seven options", "Q?\n* a\n- b\n- c\n- d\n- e\n- f\n- g"],
  ])("rejects %s", (_name, text) => {
    expect(parseQuizText(text)).toBeNull();
  });
});
