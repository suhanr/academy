import { describe, expect, it } from "vitest";
import { randomToken, sha256 } from "@/lib/tokens";

describe("tokens", () => {
  it("randomToken is URL-safe and unique per call", () => {
    const a = randomToken();
    const b = randomToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a).not.toBe(b);
  });

  it("randomToken defaults to 32 bytes (43 base64url chars) and honours the size", () => {
    expect(randomToken()).toHaveLength(43);
    expect(randomToken(16)).toHaveLength(22);
  });

  it("sha256 returns the known hex digest", () => {
    expect(sha256("a")).toBe("ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb");
  });
});
