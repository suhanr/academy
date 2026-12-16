import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

function run(path: string) {
  return proxy(new NextRequest(new URL(`http://localhost:3000${path}`)));
}

function passesThrough(response: Response) {
  return response.headers.get("x-middleware-next") === "1";
}

describe("proxy", () => {
  it("returns 404 for a truncated percent-escape in a dynamic segment", async () => {
    const response = run("/courses/%E0%A4%A");
    expect(response.status).toBe(404);
    expect(passesThrough(response)).toBe(false);
    expect(await response.text()).toBe("Not found");
  });

  it("returns 404 for a lone percent sign", () => {
    expect(run("/%").status).toBe(404);
  });

  it("passes through valid percent-encoded Bangla", () => {
    const response = run("/courses/%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE");
    expect(response.status).toBe(200);
    expect(passesThrough(response)).toBe(true);
  });

  it("passes through a plain path", () => {
    expect(passesThrough(run("/courses/hello"))).toBe(true);
  });

  it("passes through the health endpoint", () => {
    expect(passesThrough(run("/api/health"))).toBe(true);
  });

  it("sets a CSP whose nonce matches the forwarded request headers", () => {
    const response = run("/courses/hello");
    const csp = response.headers.get("content-security-policy")!;
    const nonce = /'nonce-([^']+)'/.exec(csp)![1];
    // NextResponse.next({request}) exposes forwarded request headers as x-middleware-request-*.
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(response.headers.get("x-middleware-override-headers")).toContain("x-nonce");
  });

  it("uses a different nonce for every request", () => {
    const nonceOf = (r: Response) => /'nonce-([^']+)'/.exec(r.headers.get("content-security-policy")!)![1];
    expect(nonceOf(run("/"))).not.toBe(nonceOf(run("/")));
  });

  it("overrides a client-supplied nonce or CSP header", () => {
    const request = new NextRequest(new URL("http://localhost:3000/"), {
      headers: { "x-nonce": "attacker", "content-security-policy": "default-src *" },
    });
    const response = proxy(request);
    expect(response.headers.get("x-middleware-request-x-nonce")).not.toBe("attacker");
    expect(response.headers.get("x-middleware-request-content-security-policy")).toContain("strict-dynamic");
  });

  it("applies the CSP to the malformed-escape 404 too", () => {
    const response = run("/courses/%E0%A4%A");
    expect(response.status).toBe(404);
    const csp = response.headers.get("content-security-policy")!;
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  });

  it.each(["/courses/%E0%A4%A", "/%FF", "/api/x/%", "/%25E0"])("handles odd escapes in %s without throwing", (path) => {
    const status = run(path).status;
    expect([200, 404]).toContain(status);
  });
});
