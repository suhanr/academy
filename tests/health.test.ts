import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { db } from "@/lib/db";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 200 {status:\"ok\"} when the database answers", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("returns 503 {status:\"error\"} and no detail when the query rejects", async () => {
    vi.spyOn(db, "$queryRaw").mockRejectedValue(new Error("connect ECONNREFUSED secret-host:5432"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await GET();
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ status: "error" });
    expect(text).not.toContain("secret-host");
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it("returns 503 {status:\"error\"} when the environment is invalid and logs only variable names", async () => {
    vi.stubEnv("APP_URL", "not-a-url-xyz123");
    vi.resetModules();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { GET: freshGet } = await import("@/app/api/health/route");
      const res = await freshGet();
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ status: "error" });
      expect(logged).toHaveBeenCalledWith("health: invalid environment: APP_URL");
      expect(JSON.stringify(logged.mock.calls)).not.toContain("xyz123");
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it("returns 503 {status:\"error\"} when DATABASE_URL is missing", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    vi.spyOn(console, "error").mockImplementation(() => {});
    // `@/lib/db` reuses a client cached on globalThis in tests; drop it so the fresh import
    // behaves like a cold start of the server.
    const g = globalThis as unknown as { __academyDb?: unknown };
    const cached = g.__academyDb;
    delete g.__academyDb;
    try {
      const { GET: freshGet } = await import("@/app/api/health/route");
      const res = await freshGet();
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ status: "error" });
    } finally {
      g.__academyDb = cached;
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
