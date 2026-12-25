import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const me = vi.hoisted(() => ({ user: null as null | { id: string; role: string } }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: vi.fn(), delete: vi.fn() }),
  headers: async () => ({ get: () => null }),
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/server/auth/guards", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/auth/guards")>();
  return { ...real, requireAdmin: async () => real.assertAdmin(me.user as never) };
});

import { GET as download } from "@/app/admin/security/backup/[id]/route";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { totpCode, totpStep } from "@/server/auth/totp";
import { getTwoStep, resetTwoStepRateLimits } from "@/server/auth/two-step";
import { getBackupKey } from "@/server/backup/service";
import * as actions from "@/server/security/actions";
import { makeUser, resetDb } from "../helpers/db";

const OWN = "Own-Login-Password-1";
const BACKUP = "তিনটা লাল ঘুড়ি উড়ছে";
let admin: { id: string };
let root: string;

function form(values: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}
const get = (id: string) => download(new Request("http://localhost/x"), { params: Promise.resolve({ id }) });

beforeEach(async () => {
  await resetDb();
  resetTwoStepRateLimits();
  revalidatePath.mockClear();
  admin = await makeUser({ role: "ADMIN" });
  await db.user.update({ where: { id: admin.id }, data: { passwordHash: await hashPassword(OWN) } });
  me.user = { id: admin.id, role: "ADMIN" };
  root = await mkdtemp(path.join(os.tmpdir(), "security-"));
  vi.stubEnv("VIDEO_DIR", root);
  return async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  };
});

describe("security actions", () => {
  it("refuse everyone who is not an admin, before anything happens", async () => {
    for (const user of [null, { id: admin.id, role: "STUDENT" }]) {
      me.user = user;
      const calls = [
        actions.startPairingAction(),
        actions.cancelPairingAction(),
        actions.confirmPairingAction(form({ code: "123456" })),
        actions.turnOffTwoStepAction(form({ password: OWN, code: "123456" })),
        actions.renewCodesAction(form({ password: OWN, code: "123456" })),
        actions.markEventsSeenAction(new Date().toISOString()),
        actions.setBackupPasswordAction(form({ password: OWN, backupPassword: BACKUP })),
        actions.startBackupAction(),
      ];
      for (const call of calls) await expect(call).rejects.toMatchObject({ name: "ForbiddenError" });
      expect((await get("x")).status).toBe(403);
    }
    expect(await getTwoStep(admin.id)).toEqual({ state: "off" });
    expect(await getBackupKey()).toBeNull();
  });

  it("pair a phone, hand out the codes once and turn it off again", async () => {
    expect(await actions.startPairingAction()).toEqual({ ok: true });
    const pairing = await getTwoStep(admin.id);
    if (pairing.state !== "pairing") throw new Error(pairing.state);
    expect(await actions.confirmPairingAction(form({ code: "12" }))).toEqual({ ok: false, error: "security.error.wrongCode" });
    expect(await actions.confirmPairingAction(form({}))).toEqual({ ok: false, error: "auth.invalidInput" });
    const done = await actions.confirmPairingAction(form({ code: totpCode(pairing.secret, totpStep(new Date())) }));
    if (!done.ok || !done.codes) throw new Error("not paired");
    expect(done.codes).toHaveLength(8);
    expect(revalidatePath).toHaveBeenCalledWith("/admin", "layout");
    expect(await actions.turnOffTwoStepAction(form({ password: "wrong", code: done.codes[0] }))).toEqual({ ok: false, error: "security.error.wrongPassword" });
    const renewed = await actions.renewCodesAction(form({ password: OWN, code: done.codes[0] }));
    if (!renewed.ok || !renewed.codes) throw new Error("no new codes");
    expect(await actions.turnOffTwoStepAction(form({ password: OWN, code: done.codes[1] }))).toEqual({ ok: false, error: "security.error.wrongCode" });
    expect(await actions.turnOffTwoStepAction(form({ password: OWN, code: renewed.codes[1] }))).toEqual({ ok: true });
    expect(await getTwoStep(admin.id)).toEqual({ state: "off" });
  });

  it("mark alerts as seen up to a time, and refuse anything else", async () => {
    await db.securityEvent.create({ data: { kind: "BACKUP_FAILED" } });
    expect(await actions.markEventsSeenAction("yesterday")).toEqual({ ok: false, error: "auth.invalidInput" });
    expect(await actions.markEventsSeenAction(new Date().toISOString())).toEqual({ ok: true });
    expect(await db.securityEvent.count({ where: { seenAt: null } })).toBe(0);
  });

  it("set the backup password only with the login password, and never to the same one", async () => {
    expect(await actions.startBackupAction()).toEqual({ ok: false, error: "security.backup.error.noKey" });
    expect(await actions.setBackupPasswordAction(form({ password: "wrong", backupPassword: BACKUP }))).toEqual({ ok: false, error: "security.error.wrongPassword" });
    expect(await actions.setBackupPasswordAction(form({ password: OWN, backupPassword: OWN }))).toEqual({ ok: false, error: "security.error.samePassword" });
    expect(await actions.setBackupPasswordAction(form({ password: OWN, backupPassword: "short" }))).toEqual({ ok: false, error: "security.backup.error.weak" });
    expect(await getBackupKey()).toBeNull();
    expect(await actions.setBackupPasswordAction(form({ password: OWN, backupPassword: BACKUP }))).toEqual({ ok: true });
    expect(await getBackupKey()).not.toBeNull();
  });

  it("make a backup in the background and let an admin download it", async () => {
    await actions.setBackupPasswordAction(form({ password: OWN, backupPassword: BACKUP }));
    expect(await actions.startBackupAction()).toEqual({ ok: true });
    await vi.waitFor(async () => expect(await db.backupRun.count({ where: { fileName: { not: null } } })).toBe(1), { timeout: 15_000 });
    const run = await db.backupRun.findFirstOrThrow();
    const response = await get(run.id);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe(`attachment; filename="${run.fileName}"`);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.length).toBe(Number(run.sizeBytes));
    expect(body.subarray(0, 8).toString()).toBe("SHIKHIBK");
    expect((await get("nope")).status).toBe(404);
    expect((await db.auditLog.findMany({ orderBy: { createdAt: "asc" } })).map((a) => a.action)).toEqual(["backup.password", "backup.start", "backup.download"]);
  }, 30_000);
});
