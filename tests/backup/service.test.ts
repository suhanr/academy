import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { BACKUPS_KEPT, getBackupKey, listBackups, openBackup, recoverBackups, setBackupPassword, startBackup } from "@/server/backup/service";
import { backupIfDue, isBackupDue } from "@/server/backup/worker";
import { makeUser, resetDb } from "../helpers/db";

const PASSWORD = "তিনটা লাল ঘুড়ি উড়ছে";
let root: string;

const files = () => readdir(path.join(root, "backups")).catch(() => []);
const makeOne = async (now?: Date) => {
  const { id, done } = await startBackup(null, now);
  await done;
  return id;
};

beforeEach(async () => {
  await resetDb();
  root = await mkdtemp(path.join(os.tmpdir(), "backup-"));
  vi.stubEnv("VIDEO_DIR", root);
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  return async () => {
    err.mockRestore();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  };
});

describe("backup password", () => {
  it("stores only the salt and the public key, and writes who set it", async () => {
    expect(await getBackupKey()).toBeNull();
    await expect(startBackup(null)).rejects.toMatchObject({ code: "NO_KEY" });
    await expect(setBackupPassword("এগারো অক্ষর".slice(0, 11), "a1")).rejects.toMatchObject({ code: "WEAK_PASSWORD" });
    await setBackupPassword(PASSWORD, "a1");
    const row = await db.siteSetting.findUniqueOrThrow({ where: { key: "backup.key" } });
    expect(Object.keys(JSON.parse(row.value))).toEqual(["salt", "publicKey"]);
    expect(row.value).not.toContain(PASSWORD);
    const first = await getBackupKey();
    expect(first?.key.publicKey).toHaveLength(32);
    await setBackupPassword(PASSWORD, "a1");
    expect((await getBackupKey())?.key.publicKey.equals(first?.key.publicKey ?? Buffer.alloc(0))).toBe(false);
    expect((await db.auditLog.findMany()).map((a) => [a.actorId, a.action])).toEqual([["a1", "backup.password"], ["a1", "backup.password"]]);
  });
});

describe("making backups", () => {
  beforeEach(() => setBackupPassword(PASSWORD, "a1"));

  it("writes a private file, lists it and opens it for the download", async () => {
    const id = await makeOne(new Date("2026-12-25T21:00:01.234Z"));
    expect(await files()).toEqual(["academy-2026-12-25T21-00-01-234Z.backup"]);
    const [row] = await listBackups();
    expect(row).toMatchObject({ id, state: "ready", error: null });
    const opened = await openBackup(id);
    expect(opened?.size).toBe(row.sizeBytes);
    opened?.stream.destroy();
    await rm(path.join(root, "backups"), { recursive: true });
    expect((await listBackups())[0].state).toBe("gone");
    expect(await openBackup(id)).toBeNull();
    expect(await openBackup("nope")).toBeNull();
  });

  it("never leaves the backups folder, whatever a row says", async () => {
    await writeFile(path.join(root, "secret.backup"), "x");
    const run = await db.backupRun.create({ data: { finishedAt: new Date(), fileName: "../secret.backup" } });
    expect(await openBackup(run.id)).toBeNull();
  });

  it("makes one at a time", async () => {
    const results = await Promise.allSettled([startBackup(null), startBackup(null), startBackup(null)]);
    const started = results.filter((r) => r.status === "fulfilled");
    expect(started).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toMatchObject({ code: "BUSY" });
    await started[0].value.done;
    expect(await db.backupRun.count()).toBe(1);
    await makeOne();
  });

  it("keeps the newest fourteen files", async () => {
    await db.backupRun.create({ data: { startedAt: new Date("2026-01-01T00:00:00Z"), finishedAt: new Date("2026-01-01T00:01:00Z"), error: "x" } });
    for (let day = 1; day <= BACKUPS_KEPT + 2; day++) await makeOne(new Date(Date.UTC(2026, 1, day, 21)));
    const names = (await files()).sort();
    expect(names).toHaveLength(BACKUPS_KEPT);
    expect(names[0]).toContain("2026-02-03");
    const rows = await listBackups();
    expect(rows).toHaveLength(BACKUPS_KEPT); // the old failure is forgotten too
    expect(rows.every((r) => r.state === "ready")).toBe(true);
  }, 30_000);

  it("a failure leaves no file, tells the owner and does not reject", async () => {
    await writeFile(path.join(root, "backups"), "a file where the folder should be");
    const id = await makeOne();
    const run = await db.backupRun.findUniqueOrThrow({ where: { id } });
    expect(run.finishedAt).not.toBeNull();
    expect(run.error).toBeTruthy();
    expect((await listBackups())[0].state).toBe("failed");
    expect(await db.securityEvent.findMany({ select: { kind: true } })).toEqual([{ kind: "BACKUP_FAILED" }]);
  });

  it("closes a run whose process died and clears its half file", async () => {
    await mkdir(path.join(root, "backups"));
    await writeFile(path.join(root, "backups", "academy-1.backup.part"), "half");
    await db.backupRun.create({ data: {} });
    await recoverBackups();
    expect(await files()).toEqual([]);
    expect((await listBackups())[0]).toMatchObject({ state: "failed", error: "INTERRUPTED" });
    expect(await db.securityEvent.count()).toBe(0);
  });
});

describe("once a night", () => {
  const at = (iso: string) => new Date(iso);
  const good = (iso: string) => ({ startedAt: at(iso), good: true });
  const bad = (iso: string) => ({ startedAt: at(iso), good: false });

  it("is due when nothing was made since 3 at night in Bangladesh (21:00 UTC)", () => {
    expect(isBackupDue(at("2026-12-25T10:00:00Z"), null, null)).toBe(true);
    expect(isBackupDue(at("2026-12-25T10:00:00Z"), at("2026-12-24T21:03:00Z"), good("2026-12-24T21:03:00Z"))).toBe(false);
    expect(isBackupDue(at("2026-12-25T20:59:00Z"), at("2026-12-24T21:03:00Z"), good("2026-12-24T21:03:00Z"))).toBe(false);
    expect(isBackupDue(at("2026-12-25T21:00:00Z"), at("2026-12-25T20:50:00Z"), good("2026-12-25T20:50:00Z"))).toBe(true);
    // The server was off all night.
    expect(isBackupDue(at("2026-12-26T09:00:00Z"), at("2026-12-24T21:03:00Z"), good("2026-12-24T21:03:00Z"))).toBe(true);
  });

  it("waits six hours after a failure or a crash", () => {
    const last = at("2026-12-24T21:03:00Z");
    expect(isBackupDue(at("2026-12-25T21:20:00Z"), last, bad("2026-12-25T21:00:00Z"))).toBe(false);
    expect(isBackupDue(at("2026-12-26T03:00:00Z"), last, bad("2026-12-25T21:00:00Z"))).toBe(true);
  });

  it("does nothing without a password, then one per night, also after a restart", async () => {
    await makeUser();
    expect(await backupIfDue(at("2026-12-25T10:00:00Z"))).toBe(false);
    await setBackupPassword(PASSWORD, "a1");
    expect(await backupIfDue(at("2026-12-25T10:00:00Z"))).toBe(true);
    expect(await backupIfDue(at("2026-12-25T10:10:00Z"))).toBe(false);
    expect(await backupIfDue(at("2026-12-25T21:05:00Z"))).toBe(true);
    expect(await backupIfDue(at("2026-12-25T21:15:00Z"))).toBe(false);
    expect(await files()).toHaveLength(2);
  });
});
