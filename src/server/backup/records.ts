import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { BackupError } from "./errors";

// What is inside the encryption: records of one letter, a length and that many bytes.
//   M  what this backup is            { version, createdAt, migrations }
//   T  the rows of a table follow     { name, columns }
//   R  some rows (gzip)               [[value or null, ...], ...], every value as PostgreSQL text
//   F  a file follows                 { path, size }
//   D  bytes of that file
//   E  the end                        { tables, rows, files }
export type RecordKind = "M" | "T" | "R" | "F" | "D" | "E";
export type BackupRecord = { kind: RecordKind; data: Buffer };

export type Manifest = { version: 1; createdAt: string; migrations: string[] };
export type TableHead = { name: string; columns: string[] };
export type FileHead = { path: string; size: number };
export type Totals = { tables: number; rows: number; files: number };
export type Row = (string | null)[];

const HEAD_BYTES = 5;
// Far above anything the writer makes; keeps a wrong length from asking for gigabytes.
const MAX_RECORD_BYTES = 256 * 1024 * 1024;

/** The letter and length in front of `length` bytes. */
export function recordHead(kind: RecordKind, length: number): Buffer {
  const head = Buffer.alloc(HEAD_BYTES);
  head.write(kind, 0, "latin1");
  head.writeUInt32BE(length, 1);
  return head;
}

function record(kind: RecordKind, data: Buffer): Buffer {
  return Buffer.concat([recordHead(kind, data.length), data]);
}

export function jsonRecord(kind: RecordKind, value: Manifest | TableHead | FileHead | Totals): Buffer {
  return record(kind, Buffer.from(JSON.stringify(value)));
}

export async function rowsRecord(rows: Row[]): Promise<Buffer> {
  return record("R", await promisify(gzip)(JSON.stringify(rows), { level: 6 }));
}

export async function readRowsJson(data: Buffer): Promise<string> {
  return (await promisify(gunzip)(data)).toString("utf8");
}

export async function* readRecords(plain: AsyncIterable<Buffer>): AsyncGenerator<BackupRecord> {
  let kind: RecordKind | null = null; // null: `target` collects the head of the next record
  let target = Buffer.alloc(HEAD_BYTES);
  let filled = 0;
  for await (const part of plain) {
    let at = 0;
    for (;;) {
      const copied = part.copy(target, filled, at);
      filled += copied;
      at += copied;
      if (filled < target.length) break;
      filled = 0;
      if (kind === null) {
        const size = target.readUInt32BE(1);
        if (size > MAX_RECORD_BYTES) throw new BackupError("DAMAGED");
        kind = target.toString("latin1", 0, 1) as RecordKind;
        target = Buffer.alloc(size);
      } else {
        yield { kind, data: target };
        kind = null;
        target = Buffer.alloc(HEAD_BYTES);
      }
    }
  }
  if (kind !== null || filled > 0) throw new BackupError("DAMAGED");
}
