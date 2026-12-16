import { afterEach, describe, expect, it, vi } from "vitest";
import { logUnexpected } from "@/server/log";

afterEach(() => vi.restoreAllMocks());

describe("logUnexpected", () => {
  it("logs the error name and only the first line of the message", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logUnexpected("someAction", new Error("boom happened\nargs: { passwordHash: SECRET }"));
    const logged = spy.mock.calls.flat().join(" ");
    expect(logged).toContain("someAction");
    expect(logged).toContain("Error: boom happened");
    expect(logged).not.toContain("SECRET");
  });

  it("does not log non-Error values", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logUnexpected("someAction", { secret: "SECRET" });
    expect(spy.mock.calls.flat().join(" ")).not.toContain("SECRET");
  });
});
