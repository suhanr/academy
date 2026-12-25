import { db } from "@/lib/db";
import { logUnexpected } from "@/server/log";
import { BackupError } from "./errors";
import { getBackupKey, recoverBackups, startBackup } from "./service";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// 3 at night in Bangladesh (no summer time there), when hardly anyone is learning.
const NIGHTLY_AT = 21 * HOUR;
// After a failure or a crash. Long enough that a backup that takes the server down cannot do so all day.
const RETRY_AFTER = 6 * HOUR;
const CHECK_EVERY = 10 * MINUTE;

/** Once a night, decided from what is in the database, so a restart neither skips nor repeats one. */
export function isBackupDue(now: Date, lastGood: Date | null, lastTry: { startedAt: Date; good: boolean } | null): boolean {
  const lastNight = Math.floor((now.getTime() - NIGHTLY_AT) / DAY) * DAY + NIGHTLY_AT;
  if (lastGood && lastGood.getTime() >= lastNight) return false;
  return !lastTry || lastTry.good || now.getTime() - lastTry.startedAt.getTime() >= RETRY_AFTER;
}

/** Makes tonight's backup if it is still missing. Returns whether one was made (or tried). */
export async function backupIfDue(now: Date = new Date()): Promise<boolean> {
  if (!(await getBackupKey())) return false;
  const newestFirst = { startedAt: "desc" } as const;
  const [good, last] = await Promise.all([
    db.backupRun.findFirst({ where: { fileName: { not: null } }, orderBy: newestFirst, select: { startedAt: true } }),
    db.backupRun.findFirst({ orderBy: newestFirst, select: { startedAt: true, fileName: true } }),
  ]);
  if (!isBackupDue(now, good?.startedAt ?? null, last && { startedAt: last.startedAt, good: last.fileName !== null })) return false;
  try {
    await (await startBackup(null, now)).done;
    return true;
  } catch (e) {
    if (e instanceof BackupError && e.code === "BUSY") return false;
    throw e;
  }
}

let started = false;

/** Starts the background loop of the web process (idempotent). Never throws. */
export function startBackupWorker(): void {
  if (started) return;
  started = true;
  void (async () => {
    await recoverBackups().catch((e) => logUnexpected("backupWorker.init", e));
    for (;;) {
      await new Promise((r) => setTimeout(r, CHECK_EVERY));
      await backupIfDue().catch((e) => logUnexpected("backupWorker.loop", e));
    }
  })();
}
