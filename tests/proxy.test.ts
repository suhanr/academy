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
});
