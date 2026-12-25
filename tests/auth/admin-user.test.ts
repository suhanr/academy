import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { createAdminUser } from "@/server/auth/admin-user";
import { login, resetAuthRateLimits, type AuthDeps } from "@/server/auth/service";
import { createSession } from "@/server/auth/session";
import { makeUser, resetDb } from "../helpers/db";
import { InMemoryMailer } from "../helpers/mailer";
import { signedIn } from "./helpers";

const deps: AuthDeps = { mailer: new InMemoryMailer(), now: () => new Date() };

beforeEach(async () => {
  await resetDb();
  resetAuthRateLimits();
});

describe("createAdminUser", () => {
  it("creates a verified ADMIN who can log in", async () => {
    const user = await createAdminUser({ name: " Trainer ", email: " Admin@Example.COM ", password: "s3cret-pass" });
    expect(user.role).toBe("ADMIN");
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user.email).toBe("admin@example.com");
    expect(user.name).toBe("Trainer");
    expect(user.passwordHash).not.toContain("s3cret-pass");

    const res = signedIn(await login({ email: "admin@example.com", password: "s3cret-pass", ip: "1.1.1.1" }, deps));
    expect(res.user.role).toBe("ADMIN");
  });

  it("does not duplicate the user when called again for the same email", async () => {
    await createAdminUser({ name: "Trainer", email: "admin@example.com", password: "s3cret-pass" });
    const again = await createAdminUser({ name: "Trainer", email: "ADMIN@example.com", password: "s3cret-pass" });
    expect(again.role).toBe("ADMIN");
    expect(await db.user.count()).toBe(1);
  });

  it("upgrades an existing unverified student: role, verification and the supplied password", async () => {
    const student = await makeUser({
      email: "alice@example.com",
      name: "Alice",
      password: "old-password-1",
      verified: false,
    });
    const admin = await createAdminUser({ name: "Ignored", email: "Alice@Example.com", password: "new-password-2" });
    expect(admin.id).toBe(student.id);
    expect(admin.role).toBe("ADMIN");
    expect(admin.emailVerifiedAt).toBeInstanceOf(Date);
    expect(admin.name).toBe("Alice");
    expect(await db.user.count()).toBe(1);
    expect(await verifyPassword("new-password-2", admin.passwordHash)).toBe(true);
    expect(await verifyPassword("old-password-1", admin.passwordHash)).toBe(false);

    const res = signedIn(await login({ email: "alice@example.com", password: "new-password-2", ip: "1.1.1.1" }, deps));
    expect(res.user.role).toBe("ADMIN");
  });

  it("revokes the existing sessions of an upgraded account", async () => {
    const student = await makeUser({ email: "alice@example.com" });
    await createSession(student.id);
    expect(await db.session.count()).toBe(1);
    await createAdminUser({ name: "Alice", email: "alice@example.com", password: "new-password-2" });
    expect(await db.session.count()).toBe(0);
  });

  it("is the way back in after losing phone and recovery codes: two-step login goes off", async () => {
    const boss = await makeUser({ email: "boss@example.com", role: "ADMIN" });
    await db.user.update({ where: { id: boss.id }, data: { totpSecret: "JBSWY3DPEHPK3PXP", totpEnabledAt: new Date(), totpLastStep: 7, recoveryCodes: ["x"] } });
    await db.loginChallenge.create({ data: { userId: boss.id, tokenHash: "h", expiresAt: new Date(Date.now() + 60_000) } });
    const admin = await createAdminUser({ name: "Boss", email: "boss@example.com", password: "new-password-2" });
    expect(admin).toMatchObject({ totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: [] });
    expect(await db.loginChallenge.count()).toBe(0);
    signedIn(await login({ email: "boss@example.com", password: "new-password-2", ip: "1.1.1.1" }, deps));
    expect(await db.securityEvent.findMany({ select: { kind: true, userId: true } })).toEqual([{ kind: "TWO_STEP_OFF", userId: boss.id }]);
    expect(await db.auditLog.findMany({ select: { action: true, actorId: true, entityId: true } })).toEqual([{ action: "admin.create", actorId: null, entityId: boss.id }]);
  });

  it("rejects a weak password without touching the database", async () => {
    await expect(createAdminUser({ name: "T", email: "a@example.com", password: "short" })).rejects.toMatchObject({
      name: "AuthError",
      code: "WEAK_PASSWORD",
    });
    expect(await db.user.count()).toBe(0);
  });

  it("rejects an invalid email or empty name", async () => {
    await expect(createAdminUser({ name: "T", email: "not-an-email", password: "s3cret-pass" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await expect(createAdminUser({ name: "  ", email: "a@example.com", password: "s3cret-pass" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    expect(await db.user.count()).toBe(0);
  });

  it("does not downgrade or demote: an existing admin stays ADMIN", async () => {
    await makeUser({ email: "boss@example.com", role: "ADMIN" });
    const u = await createAdminUser({ name: "Boss", email: "boss@example.com", password: "s3cret-pass" });
    expect(u.role).toBe("ADMIN");
    expect(await db.user.count()).toBe(1);
  });
});
