import "dotenv/config";
import { BackupError, type BackupErrorCode } from "@/server/backup/errors";
import { restoreBackup } from "@/server/backup/restore";
import { videoRoot } from "@/server/video/storage";

const USAGE = `Usage: BACKUP_PASSWORD='…' npx tsx scripts/restore-backup.ts <file.backup> [--overwrite]
Restores into DATABASE_URL (migrated, normally empty) and VIDEO_DIR.
--overwrite empties a database that already holds data first. Stop the app before you use it.`;

const MESSAGES: Partial<Record<BackupErrorCode, string>> = {
  NOT_A_BACKUP: "This file is not a backup of this site.",
  WRONG_PASSWORD: "The backup password is wrong. Use the one that was set when this backup was made.",
  DAMAGED: "The file is incomplete or was changed. Nothing was restored. Try another copy.",
  NOT_EMPTY: "The database already holds data. Nothing was changed. Add --overwrite to replace all of it.",
  SCHEMA: "The database does not match the backup. Run the migrations of the release that made it.",
};

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const overwrite = args.includes("--overwrite");
  const [file, ...rest] = args.filter((a) => a !== "--overwrite");
  const { BACKUP_PASSWORD: password, DATABASE_URL: databaseUrl } = process.env;
  if (!file || rest.length > 0 || !password || !databaseUrl) {
    console.error(USAGE);
    return 2;
  }
  try {
    const done = await restoreBackup({ file, password, databaseUrl, videoDir: videoRoot(), overwrite });
    console.log(`Restored the backup of ${done.createdAt}: ${done.rows} rows in ${done.tables} tables, ${done.files} files.`);
    console.log("Lesson videos are not part of a backup: upload them again if their files are gone.");
    return 0;
  } catch (e) {
    const known = e instanceof BackupError ? MESSAGES[e.code] : undefined;
    // Never the password or a query: only the first line of the reason.
    const reason = e instanceof Error ? e.message.split("\n")[0] : "unknown error";
    console.error(known ? `Failed: ${known}${e instanceof BackupError && e.message !== e.code ? ` (${reason})` : ""}` : `Failed: ${reason}`);
    return 1;
  }
}

process.exitCode = await main();
