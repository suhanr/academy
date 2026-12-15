import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieGet = vi.fn<(name: string) => { value: string } | undefined>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: cookieGet }),
}));

import { bn } from "@/lib/i18n/bn";
import { en } from "@/lib/i18n/en";
import { getLang, getT } from "@/lib/i18n";

describe("i18n dictionaries", () => {
  it("have identical key sets", () => {
    expect(Object.keys(bn).sort()).toEqual(Object.keys(en).sort());
  });

  it("have no empty values", () => {
    for (const dict of [bn, en]) {
      for (const [k, v] of Object.entries(dict)) expect(v.trim(), k).not.toBe("");
    }
  });

  it("Bangla values contain Bangla script (no placeholder transliteration)", () => {
    const allowedLatin = new Set(["brand.name", "lang.switch"]);
    for (const [k, v] of Object.entries(bn)) {
      if (allowedLatin.has(k)) continue;
      expect(v, k).toMatch(/[ঀ-৿]/);
    }
  });
});

describe("getT", () => {
  it("returns the English string for en", () => {
    expect(getT("en")("nav.courses")).toBe(en["nav.courses"]);
    expect(getT("en")("nav.courses")).toBe("Courses");
  });

  it("returns the Bangla string for bn", () => {
    expect(getT("bn")("nav.courses")).toBe(bn["nav.courses"]);
    expect(getT("bn")("nav.courses")).not.toBe("Courses");
  });
});

describe("getLang", () => {
  beforeEach(() => cookieGet.mockReset());

  it("defaults to bn when the cookie is absent", async () => {
    cookieGet.mockReturnValue(undefined);
    expect(await getLang()).toBe("bn");
    expect(cookieGet).toHaveBeenCalledWith("academy_lang");
  });

  it("reads en from the cookie", async () => {
    cookieGet.mockReturnValue({ value: "en" });
    expect(await getLang()).toBe("en");
  });

  it("reads bn from the cookie", async () => {
    cookieGet.mockReturnValue({ value: "bn" });
    expect(await getLang()).toBe("bn");
  });

  it("falls back to bn for invalid values", async () => {
    cookieGet.mockReturnValue({ value: "fr" });
    expect(await getLang()).toBe("bn");
  });
});
