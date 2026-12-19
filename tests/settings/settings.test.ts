import { beforeEach, describe, expect, it } from "vitest";
import { getSetting, setSetting } from "@/server/settings/service";
import { resetDb } from "../helpers/db";

describe("site settings", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("is empty until set, then returns the trimmed value", async () => {
    expect(await getSetting("hero.video")).toBe("");
    await setSetting("hero.video", "  https://youtu.be/dQw4w9WgXcQ  ");
    expect(await getSetting("hero.video")).toBe("https://youtu.be/dQw4w9WgXcQ");
  });

  it("overwrites, and an empty value removes it", async () => {
    await setSetting("hero.video", "a");
    await setSetting("hero.video", "b");
    expect(await getSetting("hero.video")).toBe("b");
    await setSetting("hero.video", "  ");
    expect(await getSetting("hero.video")).toBe("");
  });
});
