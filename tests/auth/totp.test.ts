import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, matchTotp, newTotpSecret, otpauthUri, totpCode, totpStep } from "@/server/auth/totp";

// RFC 6238 appendix B (SHA-1). Its codes have 8 digits; a 6-digit code is their last six.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));
const at = (sec: number) => new Date(sec * 1000);

describe("base32", () => {
  it("matches the RFC 4648 vectors (without padding)", () => {
    for (const [plain, coded] of [["", ""], ["f", "MY"], ["fo", "MZXQ"], ["foo", "MZXW6"], ["foob", "MZXW6YQ"], ["fooba", "MZXW6YTB"], ["foobar", "MZXW6YTBOI"]]) {
      expect(base32Encode(Buffer.from(plain))).toBe(coded);
      expect(base32Decode(coded).toString()).toBe(plain);
    }
  });

  it("reads lower case, spaces and padding, and refuses anything else", () => {
    expect(base32Decode("mzxw 6ytb oi======").toString()).toBe("foobar");
    expect(() => base32Decode("MZXW1")).toThrow();
  });
});

describe("totp", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("gives the RFC 6238 code at %i s", (sec, code) => {
    expect(totpCode(RFC_SECRET, totpStep(at(sec)))).toBe(code);
  });

  it("accepts a phone clock that is one step off either way, and not two", () => {
    const now = at(1_800_000_010);
    const step = totpStep(now);
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step), now)).toBe(step);
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 1), now)).toBe(step - 1);
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step + 1), now)).toBe(step + 1);
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 2), now)).toBeNull();
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step + 2), now)).toBeNull();
  });

  it("refuses anything that is not six ASCII digits", () => {
    for (const bad of ["", "12345", "1234567", "12a456", "১২৩৪৫৬", "      "]) expect(matchTotp(RFC_SECRET, bad, at(59))).toBeNull();
  });

  it("makes 160-bit secrets that differ", () => {
    const [a, b] = [newTotpSecret(), newTotpSecret()];
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(a).not.toBe(b);
  });

  it("builds the address an authenticator app reads", () => {
    const uri = new URL(otpauthUri("ABCD", "me+x@example.com"));
    expect(uri.protocol).toBe("otpauth:");
    expect(decodeURIComponent(uri.pathname)).toContain("Shikhi.AI:me+x@example.com");
    expect(uri.searchParams.get("secret")).toBe("ABCD");
    expect(uri.searchParams.get("issuer")).toBe("Shikhi.AI");
  });
});
