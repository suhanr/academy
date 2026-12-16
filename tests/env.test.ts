import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const VALID = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/academy_test",
  APP_URL: "http://localhost:3000",
  MAIL_FROM: "Academy <no-reply@example.com>",
  MAIL_TRANSPORT: "console",
  SMTP_URL: "",
};

async function loadEnv(over: Record<string, string> = {}) {
  vi.resetModules();
  for (const [k, v] of Object.entries({ ...VALID, ...over })) vi.stubEnv(k, v);
  return (await import("@/lib/env")).env;
}

describe("env", () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => vi.unstubAllEnvs());

  it("parses a valid environment", async () => {
    const env = await loadEnv();
    expect(env.DATABASE_URL).toBe(VALID.DATABASE_URL);
    expect(env.APP_URL).toBe(VALID.APP_URL);
    expect(env.MAIL_FROM).toBe(VALID.MAIL_FROM);
  });

  it("defaults MAIL_TRANSPORT to console", async () => {
    const env = await loadEnv({ MAIL_TRANSPORT: "" });
    expect(env.MAIL_TRANSPORT).toBe("console");
  });

  it("throws when MAIL_TRANSPORT=smtp without SMTP_URL", async () => {
    await expect(loadEnv({ MAIL_TRANSPORT: "smtp", SMTP_URL: "" })).rejects.toThrow(/SMTP_URL/);
  });

  it("accepts MAIL_TRANSPORT=smtp with SMTP_URL", async () => {
    const env = await loadEnv({ MAIL_TRANSPORT: "smtp", SMTP_URL: "smtp://localhost:25" });
    expect(env.SMTP_URL).toBe("smtp://localhost:25");
  });

  it("throws on an invalid APP_URL", async () => {
    await expect(loadEnv({ APP_URL: "not a url" })).rejects.toThrow();
  });

  it("treats an empty SMTP_URL as unset", async () => {
    const env = await loadEnv({ SMTP_URL: "" });
    expect(env.SMTP_URL).toBeUndefined();
  });

  describe("console mail transport in production", () => {
    it("is refused without the opt-in", async () => {
      await expect(loadEnv({ NODE_ENV: "production", MAIL_TRANSPORT: "console" })).rejects.toThrow(
        /MAIL_TRANSPORT must be smtp or disabled in production/,
      );
    });

    it("is allowed with ALLOW_CONSOLE_MAIL=1", async () => {
      const env = await loadEnv({
        NODE_ENV: "production",
        MAIL_TRANSPORT: "console",
        ALLOW_CONSOLE_MAIL: "1",
      });
      expect(env.ALLOW_CONSOLE_MAIL).toBe(true);
    });

    it("is still refused when ALLOW_CONSOLE_MAIL is not exactly 1", async () => {
      await expect(
        loadEnv({ NODE_ENV: "production", MAIL_TRANSPORT: "console", ALLOW_CONSOLE_MAIL: "true" }),
      ).rejects.toThrow(/smtp/);
    });

    it("accepts disabled without SMTP_URL or the console opt-in", async () => {
      const env = await loadEnv({ NODE_ENV: "production", MAIL_TRANSPORT: "disabled", SMTP_URL: "" });
      expect(env.MAIL_TRANSPORT).toBe("disabled");
      expect(env.SMTP_URL).toBeUndefined();
    });

    it("still requires SMTP_URL for smtp in production", async () => {
      await expect(
        loadEnv({ NODE_ENV: "production", MAIL_TRANSPORT: "smtp", SMTP_URL: "" }),
      ).rejects.toThrow(/SMTP_URL/);
    });

    it("accepts smtp with SMTP_URL", async () => {
      const env = await loadEnv({
        NODE_ENV: "production",
        MAIL_TRANSPORT: "smtp",
        SMTP_URL: "smtp://localhost:25",
      });
      expect(env.MAIL_TRANSPORT).toBe("smtp");
      expect(env.ALLOW_CONSOLE_MAIL).toBe(false);
    });

    it.each(["test", "development"])("is allowed without opt-in in %s", async (nodeEnv) => {
      const env = await loadEnv({ NODE_ENV: nodeEnv, MAIL_TRANSPORT: "console" });
      expect(env.MAIL_TRANSPORT).toBe("console");
    });
  });
});
