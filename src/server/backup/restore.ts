import { createReadStream } from "node:fs";
import { mkdir, open, rename, rm } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { isBackupPath } from "./contents";
import { decrypt } from "./crypto";
import { BackupError } from "./errors";
import { readRecords, readRowsJson, type FileHead, type Manifest, type TableHead, type Totals } from "./records";
import { listMigrations, listTables, quote, type TableInfo } from "./tables";

export type RestoreInput = {
  file: string;
  password: string;
  databaseUrl: string;
  /** VIDEO_DIR of the site: media/ and files/ go below it. */
  videoDir: string;
  /** Empty a database that already holds data. Without it such a database is refused. */
  overwrite?: boolean;
};
export type RestoreResult = Totals & { createdAt: string };

const parse = <T>(data: Buffer): T => JSON.parse(data.toString("utf8")) as T;
const records = (input: RestoreInput) => readRecords(decrypt(createReadStream(input.file), input.password));

/** Reads the whole file once without touching anything: a cut or changed file is found before any harm. */
async function inspect(input: RestoreInput): Promise<{ manifest: Manifest; tables: TableHead[]; totals: Totals }> {
  let manifest: Manifest | null = null;
  let totals: Totals | null = null;
  const tables: TableHead[] = [];
  for await (const { kind, data } of records(input)) {
    if (totals || (kind === "M") !== (manifest === null)) throw new BackupError("DAMAGED");
    if (kind === "M") manifest = parse<Manifest>(data);
    else if (kind === "T") tables.push(parse<TableHead>(data));
    else if (kind === "F" && !isBackupPath(parse<FileHead>(data).path)) throw new BackupError("DAMAGED");
    else if (kind === "E") totals = parse<Totals>(data);
  }
  if (!manifest || !totals) throw new BackupError("DAMAGED");
  return { manifest, tables, totals };
}

/** The tables of this database that the backup fills; it must know every table and column of the backup. */
async function matchTables(client: Client, manifest: Manifest, wanted: TableHead[]): Promise<TableInfo[]> {
  const tables = await listTables(client);
  if (tables.length === 0) throw new BackupError("SCHEMA", "the database has no tables yet: run the migrations first");
  const known = new Set(await listMigrations(client));
  const missing = manifest.migrations.filter((m) => !known.has(m));
  if (missing.length > 0) throw new BackupError("SCHEMA", `the database is older than the backup, migrations missing: ${missing.join(", ")}`);
  for (const head of wanted) {
    const table = tables.find((t) => t.name === head.name);
    const lost = head.columns.filter((c) => !table?.columns.some((k) => k.name === c));
    if (lost.length > 0) throw new BackupError("SCHEMA", `the database does not have ${head.name}: ${lost.join(", ")}`);
  }
  return tables;
}

async function assertEmpty(client: Client, tables: TableInfo[]): Promise<void> {
  for (const { name } of tables) {
    const { rowCount } = await client.query(`SELECT 1 FROM ${quote(name)} LIMIT 1`);
    if (rowCount) throw new BackupError("NOT_EMPTY", `the table ${name} already holds data`);
  }
}

/** Types come from the database, never from the file: nothing in a backup becomes SQL. */
function insertStatement(head: TableHead, tables: TableInfo[]): string {
  const columns = tables.find((t) => t.name === head.name)?.columns ?? [];
  const values = head.columns.map((name, i) => `(r->>${i})::${columns.find((c) => c.name === name)?.type}`);
  return `INSERT INTO ${quote(head.name)} (${head.columns.map(quote).join(", ")}) SELECT ${values.join(", ")} FROM json_array_elements($1::json) AS rows(r)`;
}

class FileWriter {
  private constructor(private readonly target: string, private readonly handle: Awaited<ReturnType<typeof open>>, private left: number) {}

  static async create(root: string, head: FileHead): Promise<FileWriter> {
    const target = path.join(root, head.path);
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    return new FileWriter(target, await open(`${target}.restore`, "w", 0o600), head.size);
  }

  async write(data: Buffer): Promise<void> {
    this.left -= data.length;
    await this.handle.writeFile(data);
  }

  async finish(): Promise<void> {
    await this.handle.close();
    if (this.left !== 0) throw new BackupError("DAMAGED");
    await rename(`${this.target}.restore`, this.target);
  }

  async abandon(): Promise<void> {
    await this.handle.close().catch(() => undefined);
    await rm(`${this.target}.restore`, { force: true });
  }
}

/** Sign-ins, half-finished sign-ins, mailed links and video passes: never brought back by a backup. */
export const OPEN_DOORS = ["Session", "LoginChallenge", "EmailToken", "PlaybackGrant"] as const;

/**
 * Puts a backup back into a migrated database and a VIDEO_DIR. The database part is one
 * transaction: it is there completely or not at all. Throws a BackupError with a plain reason.
 */
export async function restoreBackup(input: RestoreInput): Promise<RestoreResult> {
  const { manifest, tables: heads, totals } = await inspect(input);
  const client = new Client({ connectionString: input.databaseUrl });
  await client.connect();
  let file: FileWriter | null = null;
  try {
    const tables = await matchTables(client, manifest, heads);
    await client.query("BEGIN");
    if (input.overwrite) await client.query(`TRUNCATE ${tables.map((t) => quote(t.name)).join(", ")}`);
    else await assertEmpty(client, tables);
    await client.query("SET LOCAL datestyle = 'ISO, YMD'");

    let insert = "";
    const done: Totals = { tables: 0, rows: 0, files: 0 };
    for await (const { kind, data } of records(input)) {
      if (file && kind !== "D") {
        await file.finish();
        file = null;
        done.files++;
      }
      if (kind === "T") {
        insert = insertStatement(parse<TableHead>(data), tables);
        done.tables++;
      } else if (kind === "R") {
        done.rows += (await client.query(insert, [await readRowsJson(data)])).rowCount ?? 0;
      } else if (kind === "F") {
        file = await FileWriter.create(input.videoDir, parse<FileHead>(data));
      } else if (kind === "D") {
        await file?.write(data);
      }
    }
    if (done.tables !== totals.tables || done.rows !== totals.rows || done.files !== totals.files) throw new BackupError("DAMAGED");
    // Whoever was signed in on the day of the backup may have been signed out since, for a reason.
    for (const table of OPEN_DOORS) await client.query(`DELETE FROM ${quote(table)}`);
    await client.query("COMMIT");
    return { ...totals, createdAt: manifest.createdAt };
  } catch (e) {
    await file?.abandon();
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    await client.end();
  }
}
