import { lstat, open, readdir } from "node:fs/promises";
import path from "node:path";
import type { Client } from "pg";
import { BackupError } from "./errors";
import { jsonRecord, recordHead, rowsRecord, type Row } from "./records";
import { listMigrations, listTables, quote } from "./tables";

/** Folders of VIDEO_DIR that go into a backup. Lesson videos (uploads, hls, keys) are left out: far too big. */
export const FILE_FOLDERS = ["media", "files"] as const;
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
// Uploads in progress and half-written files.
const UNFINISHED = /\.(part|tmp|restore)$/;
const ROWS_PER_RECORD = 200;
const FILE_PIECE_BYTES = 256 * 1024;

/** The files a backup will hold, as paths below `root`, with their sizes. */
export async function listFiles(root: string): Promise<{ path: string; size: number }[]> {
  const out: { path: string; size: number }[] = [];
  for (const folder of FILE_FOLDERS) {
    const names = await readdir(path.join(/*turbopackIgnore: true*/ root, folder)).catch(() => [] as string[]);
    for (const name of names.sort()) {
      if (!isBackupPath(`${folder}/${name}`)) continue;
      const info = await lstat(path.join(/*turbopackIgnore: true*/ root, folder, name)).catch(() => null);
      if (info?.isFile()) out.push({ path: `${folder}/${name}`, size: info.size });
    }
  }
  return out;
}

/** Also asked while restoring: a path in a backup may never point anywhere else. */
export function isBackupPath(value: string): boolean {
  const [folder, name, ...rest] = value.split("/");
  return rest.length === 0 && (FILE_FOLDERS as readonly string[]).includes(folder) && FILE_NAME.test(name ?? "") && !UNFINISHED.test(name);
}

/**
 * Everything a backup holds, as a stream of records: the database as of one single moment, then the
 * files. Rows are read through a cursor and files in small pieces, so memory stays small.
 */
export async function* backupContents(client: Client, root: string, now: Date): AsyncGenerator<Buffer> {
  let rowCount = 0;
  let fileCount = 0;
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  let tables;
  try {
    // Values travel as PostgreSQL's own text, which reads back exactly (big numbers, dates, arrays, JSON).
    await client.query("SET LOCAL datestyle = 'ISO, YMD'");
    await client.query("SET LOCAL extra_float_digits = 3");
    yield jsonRecord("M", { version: 1, createdAt: now.toISOString(), migrations: await listMigrations(client) });
    tables = await listTables(client);
    for (const table of tables) {
      yield jsonRecord("T", { name: table.name, columns: table.columns.map((c) => c.name) });
      await client.query(`DECLARE backup_rows NO SCROLL CURSOR FOR SELECT ${table.columns.map((c) => `${quote(c.name)}::text`).join(", ")} FROM ${quote(table.name)}`);
      for (;;) {
        const { rows } = await client.query<Row>({ text: `FETCH ${ROWS_PER_RECORD} FROM backup_rows`, rowMode: "array" });
        if (rows.length > 0) yield await rowsRecord(rows);
        rowCount += rows.length;
        if (rows.length < ROWS_PER_RECORD) break;
      }
      await client.query("CLOSE backup_rows");
    }
  } finally {
    await client.query("ROLLBACK").catch(() => undefined); // read only: nothing to keep
  }

  // One buffer for all files: whoever reads this stream copies a piece before it asks for the next.
  const buffer = Buffer.allocUnsafe(FILE_PIECE_BYTES);
  for (const file of await listFiles(root)) {
    const handle = await open(path.join(/*turbopackIgnore: true*/ root, file.path), "r").catch((e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return null; // deleted while the backup ran
      throw e;
    });
    if (!handle) continue;
    try {
      const { size } = await handle.stat();
      yield jsonRecord("F", { path: file.path, size });
      let left = size;
      while (left > 0) {
        const { bytesRead } = await handle.read(buffer, 0, Math.min(left, buffer.length));
        if (bytesRead === 0) throw new BackupError("DAMAGED", `${file.path} became shorter while it was read`);
        left -= bytesRead;
        yield recordHead("D", bytesRead);
        yield buffer.subarray(0, bytesRead);
      }
      fileCount++;
    } finally {
      await handle.close();
    }
  }
  yield jsonRecord("E", { tables: tables.length, rows: rowCount, files: fileCount });
}
