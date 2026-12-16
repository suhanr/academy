import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";
import { buildCsp } from "@/lib/csp";

type Header = { key: string; value: string };

async function headersFor(source: string): Promise<Header[]> {
  const rules = await nextConfig.headers!();
  const rule = rules.find((r) => r.source === source);
  if (!rule) throw new Error(`no header rule for ${source}`);
  return rule.headers;
}

function valueOf(headers: Header[], key: string): string | undefined {
  return headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;
}

describe("security headers (next.config)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not advertise the framework", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("sets the four always-on headers on every route", async () => {
    for (const env of ["development", "production"]) {
      vi.stubEnv("NODE_ENV", env);
      const headers = await headersFor("/(.*)");
      expect(valueOf(headers, "X-Content-Type-Options")).toBe("nosniff");
      expect(valueOf(headers, "X-Frame-Options")).toBe("DENY");
      expect(valueOf(headers, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
      expect(valueOf(headers, "Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
    }
  });

  it("allows framing only YouTube's privacy-enhanced player", () => {
    const csp = buildCsp("abc", false);
    expect(csp).toContain("frame-src https://www.youtube-nocookie.com;");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("sends HSTS only in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(valueOf(await headersFor("/(.*)"), "Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );

    for (const env of ["development", "test"]) {
      vi.stubEnv("NODE_ENV", env);
      expect(valueOf(await headersFor("/(.*)"), "Strict-Transport-Security")).toBeUndefined();
    }
  });

  it("does not set the CSP in next.config (the proxy sets it, with a per-request nonce)", async () => {
    expect(valueOf(await headersFor("/(.*)"), "Content-Security-Policy")).toBeUndefined();
  });
});

describe("buildCsp", () => {
  const scriptSrc = (csp: string) => csp.split("; ").find((d) => d.startsWith("script-src "))!;

  it("puts the nonce in script-src and never allows inline or wildcard scripts", () => {
    const csp = buildCsp("abc123", false);
    expect(scriptSrc(csp)).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(scriptSrc(csp)).not.toContain("'unsafe-inline'");
    expect(scriptSrc(csp)).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/(^|[ ;])\*/);
  });

  it("locks framing, plugins, base and forms", () => {
    const csp = buildCsp("n", false);
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "upgrade-insecure-requests"]) {
      expect(csp).toContain(d);
    }
  });

  it("allows unsafe-eval only in development", () => {
    expect(scriptSrc(buildCsp("n", true))).toContain("'unsafe-eval'");
    expect(scriptSrc(buildCsp("n", false))).not.toContain("'unsafe-eval'");
  });
});
