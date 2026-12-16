import { describe, expect, it } from "vitest";
import { formatBdt, formatDate, formatDateTime, formatDuration, formatNumber } from "@/lib/format";

describe("format", () => {
  it("prefixes the taka sign and groups digits per language", () => {
    expect(formatBdt(1200, "en")).toBe("৳1,200");
    expect(formatBdt(0, "en")).toBe("৳0");
    expect(formatBdt(1200, "bn")).toBe("৳১,২০০");
    expect(formatNumber(12, "bn")).toBe("১২");
  });

  it("formats dates in Bangladesh time", () => {
    // 20:00 UTC is 02:00 the next day in Dhaka (UTC+6).
    const text = formatDateTime(new Date("2026-03-01T20:00:00Z"), "en");
    expect(text).toContain("Mar 2, 2026");
  });

  it("formats a date without time in Bangladesh time", () => {
    const text = formatDate(new Date("2026-03-01T20:00:00Z"), "en");
    expect(text).toContain("Mar 2, 2026");
    expect(text).not.toMatch(/\d:\d\d/);
  });

  it("formats lesson durations as m:ss in both languages", () => {
    expect(formatDuration(303, "en")).toBe("5:03");
    expect(formatDuration(0, "en")).toBe("0:00");
    expect(formatDuration(59.6, "en")).toBe("1:00");
    expect(formatDuration(4500, "en")).toBe("75:00");
    expect(formatDuration(303, "bn")).toBe("৫:০৩");
  });
});
