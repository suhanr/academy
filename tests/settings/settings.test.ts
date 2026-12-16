import { beforeEach, describe, expect, it } from "vitest";
import { getSetting, setSetting } from "@/server/settings/service";
import { resetDb } from "../helpers/db";

describe("site settings", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("is empty until set, then returns the trimmed value", async () => {
    expect(await getSetting("hero.videoUrl")).toBe("");
    await setSetting("hero.videoUrl", "  https://youtu.be/dQw4w9WgXcQ  ");
    expect(await getSetting("hero.videoUrl")).toBe("https://youtu.be/dQw4w9WgXcQ");
  });

  it("overwrites, and an empty value removes it", async () => {
    await setSetting("hero.videoUrl", "a");
    await setSetting("hero.videoUrl", "b");
    expect(await getSetting("hero.videoUrl")).toBe("b");
    await setSetting("hero.videoUrl", "  ");
    expect(await getSetting("hero.videoUrl")).toBe("");
  });
});
