import { describe, expect, it } from "vitest";
import { applyMark, continueLine, insertLine, type Edit } from "@/components/admin/builder/markup";

const run = (value: string, e: Edit) => value.slice(0, e.from) + e.text + value.slice(e.to);
const mark = (value: string, m: Parameters<typeof applyMark>[3], start = 0, end = start) => run(value, applyMark(value, start, end, m));

describe("applyMark", () => {
  it("marks the line of the cursor, changes the mark, and takes it off again", () => {
    expect(mark("one\ntwo\nthree", "h", 5)).toBe("one\n## two\nthree");
    expect(mark("- two", "h", 2)).toBe("## two");
    expect(mark("## two", "h", 4)).toBe("two");
    expect(mark("", "ul")).toBe("- ");
  });
  it("marks every selected line and leaves blank ones alone", () => {
    expect(mark("a\n\nb\nc", "ul", 0, 4)).toBe("- a\n\n- b\nc");
    expect(mark("a\nb", "ol", 0, 3)).toBe("1. a\n2. b");
    expect(mark("১. a\n২. b", "ol", 0, 9)).toBe("a\nb");
  });
  it("does not reach into the next line when the selection ends with a line break", () => {
    expect(mark("a\nb", "ul", 0, 2)).toBe("- a\nb");
  });
  it("makes the selected words bold and plain again", () => {
    expect(mark("make this bold", "bold", 5, 10)).toBe("make **this** bold");
    const back = applyMark("make **this** bold", 7, 11, "bold");
    expect(run("make **this** bold", back)).toBe("make this bold");
    expect(mark("a\nb", "bold", 0, 3)).toBe("a\nb");
    expect(applyMark("x ", 2, 2, "bold")).toEqual({ from: 2, to: 2, text: "****", select: [4, 4] });
  });
});

describe("continueLine", () => {
  it("goes on with a list and ends it on an empty item", () => {
    expect(run("- a", continueLine("- a", 3)!)).toBe("- a\n- ");
    expect(run("- a\n- ", continueLine("- a\n- ", 6)!)).toBe("- a\n");
    expect(run("৯. a", continueLine("৯. a", 4, (n) => `<${n}>`)!)).toBe("৯. a\n<10>. ");
  });
  it("leaves plain text and headings alone", () => {
    expect(continueLine("abc", 3)).toBeNull();
    expect(continueLine("## abc", 6)).toBeNull();
  });
});

it("puts a picture on a line of its own", () => {
  expect(run("ab", insertLine("ab", 1, "![x](/media/1)"))).toBe("a\n\n![x](/media/1)\n\nb");
  expect(run("", insertLine("", 0, "P"))).toBe("P\n");
  expect(run("a\n\n", insertLine("a\n\n", 3, "P"))).toBe("a\n\nP\n");
});
