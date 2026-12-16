import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";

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
});
