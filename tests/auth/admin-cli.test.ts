import { describe, expect, it } from "vitest";
import { parseCreateAdminInput } from "@/server/auth/admin-cli";

describe("parseCreateAdminInput", () => {
  it("reads the password from ADMIN_PASSWORD", () => {
    expect(parseCreateAdminInput(["Trainer", "admin@example.com"], { ADMIN_PASSWORD: "s3cret-pass" })).toEqual({
      ok: true,
      name: "Trainer",
      email: "admin@example.com",
      password: "s3cret-pass",
    });
  });

  it("rejects a missing ADMIN_PASSWORD", () => {
    for (const env of [{}, { ADMIN_PASSWORD: undefined }, { ADMIN_PASSWORD: "" }]) {
      const r = parseCreateAdminInput(["Trainer", "admin@example.com"], env);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toContain("ADMIN_PASSWORD");
    }
  });

  it("rejects a password passed as a third argument and never echoes it in the message", () => {
    const secret = "hunter2-very-secret";
    for (const env of [{}, { ADMIN_PASSWORD: "other-password" }]) {
      const r = parseCreateAdminInput(["Trainer", "admin@example.com", secret], env);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.message).toContain("ADMIN_PASSWORD");
        expect(r.message).not.toContain(secret);
        expect(r.message).not.toContain("other-password");
      }
    }
  });

  it("rejects a missing name or email", () => {
    const env = { ADMIN_PASSWORD: "s3cret-pass" };
    for (const argv of [[], ["Trainer"], ["", "admin@example.com"], ["Trainer", ""], ["  ", "admin@example.com"]]) {
      const r = parseCreateAdminInput(argv, env);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toContain("Usage");
    }
  });

  it("rejects extra arguments", () => {
    const secret = "extra-arg-secret";
    const r = parseCreateAdminInput(["Trainer", "admin@example.com", "a", secret], { ADMIN_PASSWORD: "s3cret-pass" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message).not.toContain(secret);
      expect(r.message).not.toContain("s3cret-pass");
    }
  });
});
