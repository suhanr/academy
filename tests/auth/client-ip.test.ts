import { describe, expect, it } from "vitest";
import { getClientIp } from "@/server/auth/client-ip";

describe("getClientIp", () => {
  it("returns unknown when the header is absent or empty", () => {
    expect(getClientIp(null)).toBe("unknown");
    expect(getClientIp("")).toBe("unknown");
    expect(getClientIp("  ,  ")).toBe("unknown");
  });

  it("uses a single entry as is", () => {
    expect(getClientIp("203.0.113.9")).toBe("203.0.113.9");
  });

  it("uses the LAST entry (appended by the trusted proxy)", () => {
    expect(getClientIp("198.51.100.1, 10.0.0.2, 203.0.113.9")).toBe("203.0.113.9");
  });

  it("ignores a spoofed first entry", () => {
    expect(getClientIp("6.6.6.6, 203.0.113.9")).toBe("203.0.113.9");
    expect(getClientIp("evil, 203.0.113.9")).toBe("203.0.113.9");
  });

  it("trims whitespace and ignores a trailing empty entry", () => {
    expect(getClientIp("  203.0.113.9  ")).toBe("203.0.113.9");
    expect(getClientIp("1.1.1.1, 203.0.113.9, ")).toBe("203.0.113.9");
  });

  it("strips the port from IPv4 addresses", () => {
    expect(getClientIp("1.2.3.4:5678")).toBe("1.2.3.4");
    expect(getClientIp("9.9.9.9, 1.2.3.4:5678")).toBe("1.2.3.4");
  });

  it("leaves IPv6 intact, and unwraps the bracketed form with a port", () => {
    expect(getClientIp("2001:db8::1")).toBe("2001:db8::1");
    expect(getClientIp("::1")).toBe("::1");
    expect(getClientIp("[2001:db8::1]:443")).toBe("2001:db8::1");
  });

  it("caps garbage at 64 characters", () => {
    const out = getClientIp("a".repeat(70));
    expect(out).toBe("a".repeat(64));
    expect(out).toHaveLength(64);
  });
});
