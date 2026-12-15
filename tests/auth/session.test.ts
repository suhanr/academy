import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/tokens";
import { ForbiddenError, assertAdmin } from "@/server/auth/guards";
import {
  SESSION_TTL_DAYS,
  createSession,
  destroyAllSessions,
  destroySession,
  getSessionUser,
} from "@/server/auth/session";
import { makeUser, resetDb } from "../helpers/db";

const DAY = 24 * 60 * 60 * 1000;
const t0 = new Date("2026-12-15T10:00:00Z");

beforeEach(async () => {
  await resetDb();
});

describe("sessions", () => {
  it("creates a session whose user can be read back without leaking the hash", async () => {
    const user = await makeUser({ name: "Alice" });
    const token = await createSession(user.id, { ip: "1.2.3.4", userAgent: "UA" }, t0);
    const found = await getSessionUser(token, t0);
    expect(found).toEqual({ id: user.id, name: "Alice", email: user.email, role: "STUDENT" });
    expect(Object.keys(found!).sort()).toEqual(["email", "id", "name", "role"]);
    const row = await db.session.findFirstOrThrow();
    expect(row.ip).toBe("1.2.3.4");
    expect(row.userAgent).toBe("UA");
    expect(row.expiresAt.getTime()).toBe(t0.getTime() + SESSION_TTL_DAYS * DAY);
  });

  it("stores only the sha256 of the raw token", async () => {
    const user = await makeUser();
    const token = await createSession(user.id);
    const rows = await db.session.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(sha256(token));
    expect(rows[0].tokenHash).not.toBe(token);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("returns null for undefined, empty and garbage tokens", async () => {
    await makeUser();
    expect(await getSessionUser(undefined)).toBeNull();
    expect(await getSessionUser("")).toBeNull();
    expect(await getSessionUser("not-a-real-token")).toBeNull();
  });

  it("is valid inside the TTL and null after it, and removes the expired row", async () => {
    const user = await makeUser();
    const token = await createSession(user.id, undefined, t0);
    expect(await getSessionUser(token, new Date(t0.getTime() + 29 * DAY))).not.toBeNull();
    expect(await getSessionUser(token, new Date(t0.getTime() + 31 * DAY))).toBeNull();
    expect(await db.session.count()).toBe(0);
  });

  it("destroySession invalidates only that session", async () => {
    const user = await makeUser();
    const a = await createSession(user.id);
    const b = await createSession(user.id);
    await destroySession(a);
    expect(await getSessionUser(a)).toBeNull();
    expect(await getSessionUser(b)).not.toBeNull();
    await expect(destroySession("unknown")).resolves.toBeUndefined();
  });

  it("destroyAllSessions invalidates every session of that user only", async () => {
    const user = await makeUser();
    const other = await makeUser();
    const a = await createSession(user.id);
    const b = await createSession(user.id);
    const c = await createSession(other.id);
    await destroyAllSessions(user.id);
    expect(await getSessionUser(a)).toBeNull();
    expect(await getSessionUser(b)).toBeNull();
    expect(await getSessionUser(c)).not.toBeNull();
  });

  it("gives every session a distinct token", async () => {
    const user = await makeUser();
    const a = await createSession(user.id);
    const b = await createSession(user.id);
    expect(a).not.toBe(b);
  });
});

describe("assertAdmin", () => {
  const base = { id: "u1", name: "N", email: "n@example.com" } as const;

  it("throws ForbiddenError for anonymous and students", () => {
    expect(() => assertAdmin(null)).toThrow(ForbiddenError);
    expect(() => assertAdmin({ ...base, role: "STUDENT" })).toThrow(ForbiddenError);
  });

  it("returns the user when ADMIN", () => {
    const admin = { ...base, role: "ADMIN" } as const;
    expect(assertAdmin(admin)).toBe(admin);
  });
});
