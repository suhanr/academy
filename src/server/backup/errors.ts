export type BackupErrorCode =
  | "NO_KEY" // no backup password was set yet
  | "WEAK_PASSWORD"
  | "BUSY" // another backup is running
  | "DISK_FULL"
  | "NOT_A_BACKUP"
  | "WRONG_PASSWORD"
  | "DAMAGED" // cut off, changed or mixed up
  | "NOT_EMPTY" // the database to restore into already holds data
  | "SCHEMA"; // the database is older than the backup, or not migrated

export class BackupError extends Error {
  readonly code: BackupErrorCode;

  constructor(code: BackupErrorCode, message?: string) {
    super(message ?? code);
    this.name = "BackupError";
    this.code = code;
  }
}
