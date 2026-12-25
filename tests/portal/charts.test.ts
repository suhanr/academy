import { describe, expect, it } from "vitest";
import { hrefWith, readList } from "@/components/portal/ListTools";
import { axisTicks } from "@/components/portal/Charts";

describe("axisTicks", () => {
  it("uses round whole steps and always reaches the highest value", () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(1)).toEqual([0, 1]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(9)).toEqual([0, 5, 10]);
    expect(axisTicks(4500)).toEqual([0, 2000, 4000, 6000]);
    expect(axisTicks(10_000)).toEqual([0, 2500, 5000, 7500, 10_000]);
    for (const max of [1, 7, 13, 99, 1234, 98_765, 2_000_001]) {
      const ticks = axisTicks(max);
      expect(ticks.at(-1)!, String(max)).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect(ticks.every(Number.isInteger)).toBe(true);
    }
  });
});

describe("list addresses", () => {
  it("reads only sensible search and page values", () => {
    expect(readList({ q: "  ria ", page: "3" })).toEqual({ q: "ria", page: 3 });
    for (const page of [undefined, "0", "-2", "x", "1.5", ["2"], "1e99"]) expect(readList({ page }).page).toBe(Array.isArray(page) ? 2 : 1);
  });

  it("leaves empty filters out of the address", () => {
    expect(hrefWith("/admin/orders", { status: "PAID", q: "", page: undefined })).toBe("/admin/orders?status=PAID");
    expect(hrefWith("/admin/orders", {})).toBe("/admin/orders");
  });
});
