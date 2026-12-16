import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/server/auth/redirect";

describe("safeNextPath", () => {
  it("accepts same-site relative paths", () => {
    expect(safeNextPath("/")).toBe("/");
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
    expect(safeNextPath("/courses/intro-to-ai?tab=1#top")).toBe("/courses/intro-to-ai?tab=1#top");
  });

  it("rejects non-strings and empty values", () => {
    for (const v of [undefined, null, 42, {}, [], ""]) {
      expect(safeNextPath(v), String(v)).toBeNull();
    }
  });

  it("rejects protocol-relative and backslash tricks", () => {
    expect(safeNextPath("//evil.example")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("\\\\evil.example")).toBeNull();
    expect(safeNextPath("/\t/evil.example")).toBeNull();
    expect(safeNextPath("/\n/evil.example")).toBeNull();
  });

  it("rejects absolute and scheme URLs", () => {
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("http://evil.example/x")).toBeNull();
    expect(safeNextPath("javascript:alert(1)")).toBeNull();
    expect(safeNextPath("dashboard")).toBeNull();
  });

  it("rejects over-long values", () => {
    expect(safeNextPath("/" + "a".repeat(3000))).toBeNull();
  });
});
