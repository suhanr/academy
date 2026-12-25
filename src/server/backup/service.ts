import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Client } from "pg";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { logUnexpected } from "@/server/log";
import { recordSecurityEvent } from "@/server/security/events";
import { videoRoot } from "@/server/video/storage";
import { backupContents, listFiles } from "./contents";
import { encrypt, newBackupKey, plainPassword, type BackupKey } from "./crypto";
import { BackupError } from "./errors";

export const BACKUPS_KEPT = 14;
export const BACKUP_PASSWORD_MIN = 12;
/** Values of BackupRun.error the page has its own words for; anything else is a technical message. */
export const INTERRUPTED = "INTERRUPTED";
// Never fill the disk: the database lives on it too.
const FREE_BYTES_LEFT = 512 * 1024 * 1024;
const FILE_NAME = /^academy-[0-9TZ-]+\.backup$/;
const LOCK_ID = 20261225;

const backupDir = () => path.join(/*turbopackIgnore: true*/ videoRoot(), "backups");

// ---- the backup password ----

const KEY_SETTING = "backup.key";
const storedKey = z.object({ salt: z.string(), publicKey: z.string() });

/** The key backups are encrypted to and when it was set, or null before the owner chose a password. */
export async function getBackupKey(): Promise<{ key: BackupKey; setAt: Date } | null> {
  const row = await db.siteSetting.findUnique({ where: { key: KEY_SETTING } });
  if (!row) return null;
  const { salt, publicKey } = storedKey.parse(JSON.parse(row.value));
  return { key: { salt: Buffer.from(salt, "base64"), publicKey: Buffer.from(publicKey, "base64") }, setAt: row.updatedAt };
}

/** From now on backups open with this password. Older files keep the password they were made with. */
export async function setBackupPassword(password: string, actorId: string): Promise<void> {
  if ([...plainPassword(password)].length < BACKUP_PASSWORD_MIN) throw new BackupError("WEAK_PASSWORD");
  const key = await newBackupKey(password);
  const value = JSON.stringify({ salt: key.salt.toString("base64"), publicKey: key.publicKey.toString("base64") });
  await db.$transaction(async (tx) => {
    await tx.siteSetting.upsert({ where: { key: KEY_SETTING }, update: { value }, create: { key: KEY_SETTING, value } });
    await recordAudit({ actorId, action: "backup.password", entityType: "Backup", entityId: "key" }, tx);
  });
}

// ---- making one ----

/** Holds the one backup lock until the connection closes (also when this process dies); null when taken. */
async function lockBackups(): Promise<Client | null> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  // Without a listener a lost connection would end the whole server.
  client.on("error", (e) => logUnexpected("backup connection", e));
  await client.connect();
  try {
    const { rows } = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_lock($1) AS locked", [LOCK_ID]);
    if (rows[0].locked) return client;
  } catch (e) {
    await client.end().catch(() => undefined);
    throw e;
  }
  await client.end();
  return null;
}

/** Whoever holds the lock knows that an unfinished run belongs to a process that died. */
async function closeDeadRuns(now: Date): Promise<void> {
  await db.backupRun.updateMany({ where: { finishedAt: null }, data: { finishedAt: now, error: INTERRUPTED } });
  for (const name of await readdir(backupDir()).catch(() => [] as string[])) {
    if (name.endsWith(".part")) await rm(path.join(/*turbopackIgnore: true*/ backupDir(), name), { force: true });
  }
}

/** At server start: a backup the last process was making is not running any more. */
export async function recoverBackups(): Promise<void> {
  const client = await lockBackups();
  if (!client) return;
  try {
    await closeDeadRuns(new Date());
  } finally {
    await client.end();
  }
}

/**
 * Starts a backup and returns at once; `done` settles when it is finished and never rejects (a
 * failure is written to the run and to the security log). Throws NO_KEY or BUSY.
 */
export async function startBackup(actorId: string | null, now: Date = new Date()): Promise<{ id: string; done: Promise<void> }> {
  const stored = await getBackupKey();
  if (!stored) throw new BackupError("NO_KEY");
  const client = await lockBackups();
  if (!client) throw new BackupError("BUSY");
  try {
    await closeDeadRuns(now);
    const run = await db.backupRun.create({ data: { startedAt: now }, select: { id: true } });
    if (actorId) await recordAudit({ actorId, action: "backup.start", entityType: "Backup", entityId: run.id });
    return { id: run.id, done: makeBackup(run.id, client, stored.key, now).finally(() => client.end().catch(() => undefined)) };
  } catch (e) {
    await client.end().catch(() => undefined);
    throw e;
  }
}

async function makeBackup(runId: string, client: Client, key: BackupKey, now: Date): Promise<void> {
  const root = videoRoot();
  const fileName = `academy-${now.toISOString().replace(/[:.]/g, "-")}.backup`;
  const target = path.join(/*turbopackIgnore: true*/ backupDir(), fileName);
  try {
    await mkdir(backupDir(), { recursive: true, mode: 0o700 });
    const need = (await listFiles(root)).reduce((sum, f) => sum + f.size, FREE_BYTES_LEFT);
    const disk = await statfs(backupDir());
    if (disk.bavail * disk.bsize < need) throw new BackupError("DISK_FULL");

    const sealed = Readable.from(encrypt(backupContents(client, root, now), key), { objectMode: false });
    // flush: on the disk before it gets its real name, so a file with that name is always whole.
    await pipeline(sealed, createWriteStream(`${target}.part`, { mode: 0o600, flush: true }));
    await rename(`${target}.part`, target);
    const { size } = await stat(target);
    await db.backupRun.update({ where: { id: runId }, data: { finishedAt: new Date(), fileName, sizeBytes: BigInt(size) } });
  } catch (e) {
    logUnexpected("backup", e);
    const error = e instanceof BackupError ? e.code : e instanceof Error ? (e.message.trim().split("\n")[0] ?? "").slice(0, 300) || e.name : "unknown error";
    await rm(`${target}.part`, { force: true }).catch(() => undefined);
    await db.backupRun.update({ where: { id: runId }, data: { finishedAt: new Date(), error } }).catch((e2) => logUnexpected("backup run", e2));
    await recordSecurityEvent({ kind: "BACKUP_FAILED", meta: { error } });
    return;
  }
  await dropOldBackups().catch((e) => logUnexpected("backup cleanup", e));
}

/** Keeps the newest good ones, and forgets failures older than those. */
async function dropOldBackups(): Promise<void> {
  const good = await db.backupRun.findMany({ where: { fileName: { not: null } }, orderBy: [{ startedAt: "desc" }, { id: "desc" }], select: { id: true, fileName: true, startedAt: true } });
  for (const old of good.slice(BACKUPS_KEPT)) {
    if (old.fileName && FILE_NAME.test(old.fileName)) await rm(path.join(/*turbopackIgnore: true*/ backupDir(), old.fileName), { force: true });
    await db.backupRun.delete({ where: { id: old.id } });
  }
  const oldest = good.slice(0, BACKUPS_KEPT).at(-1);
  if (oldest) await db.backupRun.deleteMany({ where: { fileName: null, finishedAt: { not: null }, startedAt: { lt: oldest.startedAt } } });
}

// ---- the list and the download ----

export type BackupState = "running" | "ready" | "failed" | "gone";
export type BackupRow = { id: string; startedAt: Date; state: BackupState; sizeBytes: number; error: string | null };

export async function listBackups(): Promise<BackupRow[]> {
  const runs = await db.backupRun.findMany({ orderBy: [{ startedAt: "desc" }, { id: "desc" }], take: 30 });
  return Promise.all(
    runs.map(async (run) => {
      const base = { id: run.id, startedAt: run.startedAt, sizeBytes: Number(run.sizeBytes ?? 0), error: run.error };
      if (!run.finishedAt) return { ...base, state: "running" as const };
      if (!run.fileName) return { ...base, state: "failed" as const };
      return { ...base, state: (await openPath(run.fileName)) ? ("ready" as const) : ("gone" as const) };
    }),
  );
}

async function openPath(fileName: string): Promise<{ file: string; size: number } | null> {
  if (!FILE_NAME.test(fileName)) return null;
  const file = path.join(/*turbopackIgnore: true*/ backupDir(), fileName);
  const info = await stat(file).catch(() => null);
  return info?.isFile() ? { file, size: info.size } : null;
}

/** The encrypted file of a finished run, for the download; null when there is none (any more). */
export async function openBackup(id: string): Promise<{ fileName: string; size: number; stream: Readable } | null> {
  const run = await db.backupRun.findUnique({ where: { id }, select: { fileName: true } });
  if (!run?.fileName) return null;
  const found = await openPath(run.fileName);
  return found && { fileName: run.fileName, size: found.size, stream: createReadStream(found.file) };
}
