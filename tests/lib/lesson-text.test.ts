import { describe, expect, it } from "vitest";
import { lessonBlocks } from "@/lib/lesson-blocks";
import { parseLessonText } from "@/lib/lesson-text";

const plain = (text: string) => [{ text, bold: false }];

describe("parseLessonText", () => {
  it("keeps plain paragraphs as they were typed", () => {
    expect(parseLessonText("প্রথম লাইন\nদ্বিতীয় লাইন\r\n\r\nনতুন অনুচ্ছেদ")).toEqual([
      { type: "p", text: plain("প্রথম লাইন\nদ্বিতীয় লাইন") },
      { type: "p", text: plain("নতুন অনুচ্ছেদ") },
    ]);
  });
  it("reads headings, lists, key ideas, prompts and bold", () => {
    expect(parseLessonText("## শিরোনাম\n- এক\n- **দুই**\n\n১. ধাপ\n২. পরের ধাপ\n\n> মূল কথা\n\n| তুমি শিক্ষক\n|\n| তিনটা প্রশ্ন দাও")).toEqual([
      { type: "h", text: plain("শিরোনাম") },
      { type: "ul", items: [plain("এক"), [{ text: "দুই", bold: true }]] },
      { type: "ol", items: [plain("ধাপ"), plain("পরের ধাপ")], start: 1 },
      { type: "key", text: plain("মূল কথা") },
      { type: "prompt", text: "তুমি শিক্ষক\n\nতিনটা প্রশ্ন দাও" },
    ]);
  });
  it("shows only pictures from the media library", () => {
    const id = "a".repeat(24);
    expect(parseLessonText(`![ছবি](/media/${id})`)).toEqual([{ type: "image", src: `/media/${id}`, alt: "ছবি" }]);
    expect(parseLessonText("![x](https://evil.example/a.png)")[0]!.type).toBe("p");
  });
  it("is empty for empty text", () => expect(parseLessonText(" \n\n")).toEqual([]));

  it("keeps the numbers of steps that stand apart", () => {
    const starts = parseLessonText("১. প্রথম\nব্যাখ্যা\n২. দ্বিতীয়\n৩. তৃতীয়\n\n10) দশম").flatMap((n) => (n.type === "ol" ? [[n.start, n.items.length]] : []));
    expect(starts).toEqual([[1, 1], [2, 2], [10, 1]]);
  });
});

describe("lessonBlocks", () => {
  const none = { VIDEO: false, TEXT: false, QUIZ: false, PRACTICE: false, FILE: false, LIVE: false };
  it("keeps the placed order, marks what is empty and adds unplaced content", () => {
    expect(lessonBlocks(["PRACTICE", "VIDEO"], { ...none, VIDEO: true, QUIZ: true })).toEqual([
      { kind: "PRACTICE", filled: false },
      { kind: "VIDEO", filled: true },
      { kind: "QUIZ", filled: true },
    ]);
  });
});
