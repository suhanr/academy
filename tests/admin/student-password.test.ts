import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { setTemporaryPassword } from "@/server/admin/student-password";
import { login } from "@/server/auth/service";
import { createSession } from "@/server/auth/session";
import { DisabledMailer } from "@/server/mail/mailer";
import { changePassword, PASSWORD_CHANGES } from "@/server/portal/account";
import { makeUser, resetDb } from "../helpers/db";

const deps = { mailer: new DisabledMailer(), now: () => new Date() };
let admin: { id: string };
let student: { id: string };

beforeEach(async () => {
  await resetDb();
  admin = await makeUser({ role: "ADMIN" });
  student = await makeUser({ email: "forgot@example.com", password: "old-password-1" });
});

describe("a temporary password from the admin", () => {
  it("lets the student in again, ends the old password and every open session, and is logged without the password", async () => {
    await createSession(student.id);
    await db.emailToken.create({ data: { userId: student.id, type: "RESET", tokenHash: "h", expiresAt: new Date(Date.now() + 1000) } });
    const password = await setTemporaryPassword(student.id, admin.id);
    expect(password).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(await db.session.count()).toBe(0);
    expect(await db.emailToken.count()).toBe(0);
    const from = { email: "forgot@example.com", ip: "10.1.0.1" };
    await expect(login({ ...from, password: "old-password-1" }, deps)).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(login({ ...from, password }, deps)).resolves.toMatchObject({ user: { id: student.id } });
    const logs = await db.auditLog.findMany();
    expect(logs).toMatchObject([{ action: "student.password", actorId: admin.id, entityId: student.id }]);
    expect(JSON.stringify(logs)).not.toContain(password);
  });

  it("never touches an admin account or an unknown one", async () => {
    const before = await db.user.findUniqueOrThrow({ where: { id: admin.id } });
    await expect(setTemporaryPassword(admin.id, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setTemporaryPassword("nobody", admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.user.findUniqueOrThrow({ where: { id: admin.id } })).toEqual(before);
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("changing one's own password", () => {
  it("stops after ten tries, even with the right password, and leaves other accounts alone", async () => {
    for (let i = 0; i < PASSWORD_CHANGES.max; i++) expect(await changePassword(student.id, "wrong-guess", "new-password-1", undefined)).toBe("WRONG_CURRENT");
    expect(await changePassword(student.id, "old-password-1", "new-password-1", undefined)).toBe("RATE_LIMITED");
    const other = await makeUser({ password: "old-password-2" });
    expect(await changePassword(other.id, "old-password-2", "new-password-2", undefined)).toBe("OK");
  });

  it("a too short new password says nothing about the current one", async () => {
    expect(await changePassword(student.id, "wrong-guess", "short", undefined)).toBe("WEAK");
    expect(await changePassword(student.id, "old-password-1", "short", undefined)).toBe("WEAK");
  });
});
