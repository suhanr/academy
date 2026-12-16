import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";

describe("slugify", () => {
  it("lowercases and collapses punctuation runs into single dashes", () => {
    expect(slugify("Learn AI — Basics!")).toBe("learn-ai-basics");
  });

  it("keeps Bangla letters and combining marks", () => {
    expect(slugify("এআই কোর্স")).toBe("এআই-কোর্স");
  });

  it("returns an empty string when nothing slug-worthy remains", () => {
    expect(slugify("🚀🚀")).toBe("");
    expect(slugify("   ")).toBe("");
  });

  it("trims and has no leading or trailing dashes", () => {
    expect(slugify("  --Hello  World--  ")).toBe("hello-world");
  });

  it("keeps digits", () => {
    expect(slugify("Python 101")).toBe("python-101");
  });

  it("keeps ZWJ and ZWNJ inside words so Bangla conjuncts survive", () => {
    const ra = "র\u200D্যাগ"; // র + ZWJ + ্ + য + া + গ
    expect(slugify(ra)).toBe(ra);
    expect(slugify(ra)).toContain("\u200D");
    expect(slugify(ra)).not.toContain("-");
    const zwnj = "ক\u200Cখ";
    expect(slugify(zwnj)).toBe(zwnj);
  });

  it("trims a lone ZWJ/ZWNJ at the ends or next to a separator", () => {
    expect(slugify("\u200Dabc\u200C")).toBe("abc");
    expect(slugify("a \u200D b")).toBe("a-b");
    expect(slugify("a\u200D-b")).toBe("a-b");
    expect(slugify("a-\u200Cb")).toBe("a-b");
    expect(slugify("\u200D\u200C")).toBe("");
  });

  it("removes apostrophes instead of turning them into dashes", () => {
    expect(slugify("Don't Panic")).toBe("dont-panic");
    expect(slugify("Don\u2019t Panic")).toBe("dont-panic");
    expect(slugify("'quoted'")).toBe("quoted");
  });
});
