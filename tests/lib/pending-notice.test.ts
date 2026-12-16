import { describe, expect, it } from "vitest";
import { showPendingNotice } from "@/lib/pending-notice";

describe("showPendingNotice", () => {
  it("shows the awaiting-payment notice for a pending order on a paid course", () => {
    expect(showPendingNotice(true, 1500)).toBe(true);
  });

  it("shows the enroll button again when the course became free", () => {
    expect(showPendingNotice(true, 0)).toBe(false);
  });

  it("never shows the notice without a pending order", () => {
    expect(showPendingNotice(false, 1500)).toBe(false);
    expect(showPendingNotice(false, 0)).toBe(false);
  });
});
