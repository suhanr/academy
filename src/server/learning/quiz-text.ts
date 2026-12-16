// Plain-text quiz format the trainer types (and the editor shows back):
//
//   What is 2 + 2?
//   - 3
//   * 4
//   - 5
//   # Optional explanation shown after answering.
//
// A blank line separates questions. "- " is a wrong option, "* " the single right one.

export type QuizQuestionInput = {
  text: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
};

export const QUIZ_LIMITS = { maxQuestions: 50, minOptions: 2, maxOptions: 6, maxText: 500 } as const;

/** Returns the questions, or null when the text is not a valid quiz. */
export function parseQuizText(source: string): QuizQuestionInput[] | null {
  const blocks = source
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b !== "");
  if (blocks.length === 0 || blocks.length > QUIZ_LIMITS.maxQuestions) return null;

  const questions: QuizQuestionInput[] = [];
  for (const block of blocks) {
    const textLines: string[] = [];
    const options: string[] = [];
    const explanation: string[] = [];
    let correctIndex = -1;
    for (const raw of block.split("\n")) {
      const line = raw.trim();
      if (line === "") continue;
      if (line.startsWith("- ") || line.startsWith("* ")) {
        const value = line.slice(2).trim();
        if (value === "") return null;
        if (line.startsWith("* ")) {
          if (correctIndex !== -1) return null; // exactly one right answer
          correctIndex = options.length;
        }
        options.push(value);
      } else if (line.startsWith("#")) {
        explanation.push(line.replace(/^#+\s*/, ""));
      } else if (options.length === 0) {
        textLines.push(line);
      } else {
        return null; // free text after the options started
      }
    }
    const text = textLines.join(" ").trim();
    if (text === "" || text.length > QUIZ_LIMITS.maxText) return null;
    if (options.length < QUIZ_LIMITS.minOptions || options.length > QUIZ_LIMITS.maxOptions) return null;
    if (correctIndex === -1) return null;
    if (options.some((o) => o.length > QUIZ_LIMITS.maxText)) return null;
    const joined = explanation.join(" ").trim();
    questions.push({ text, options, correctIndex, ...(joined !== "" ? { explanation: joined } : {}) });
  }
  return questions;
}

export function formatQuizText(questions: QuizQuestionInput[]): string {
  return questions
    .map((q) =>
      [
        q.text,
        ...q.options.map((o, i) => `${i === q.correctIndex ? "*" : "-"} ${o}`),
        ...(q.explanation ? [`# ${q.explanation}`] : []),
      ].join("\n"),
    )
    .join("\n\n");
}
