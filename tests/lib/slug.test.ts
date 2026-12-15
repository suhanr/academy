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
});
