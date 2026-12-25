import type { Client } from "pg";

export type TableInfo = { name: string; columns: { name: string; type: string }[] };

/** Prisma's own list of migrations: described in a backup, never copied. */
const MIGRATIONS_TABLE = "_prisma_migrations";

export const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

export async function listMigrations(client: Client): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(
    `SELECT migration_name AS name FROM ${quote(MIGRATIONS_TABLE)} WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`,
  );
  return rows.map((r) => r.name);
}

/** Every table of the public schema with its columns; a table comes after all tables it points to. */
export async function listTables(client: Client): Promise<TableInfo[]> {
  const { rows } = await client.query<{ table: string; column: string; type: string }>(
    `SELECT c.relname AS "table", a.attname AS "column", format_type(a.atttypid, a.atttypmod) AS "type"
     FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
     WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = ''
       AND c.relname <> $1
     ORDER BY c.relname, a.attnum`,
    [MIGRATIONS_TABLE],
  );
  const { rows: links } = await client.query<{ child: string; parent: string }>(
    `SELECT DISTINCT child.relname AS child, parent.relname AS parent
     FROM pg_constraint k JOIN pg_class child ON child.oid = k.conrelid JOIN pg_class parent ON parent.oid = k.confrelid
     WHERE k.contype = 'f' AND k.connamespace = 'public'::regnamespace AND k.conrelid <> k.confrelid`,
  );
  const waiting = new Map<string, TableInfo>();
  for (const r of rows) {
    const table = waiting.get(r.table) ?? { name: r.table, columns: [] };
    table.columns.push({ name: r.column, type: r.type });
    waiting.set(r.table, table);
  }
  const ordered: TableInfo[] = [];
  while (waiting.size > 0) {
    const ready = [...waiting.values()].filter((t) => !links.some((l) => l.child === t.name && waiting.has(l.parent)));
    // Tables that point at each other in a circle (there are none today) must still be backed up.
    for (const table of ready.length > 0 ? ready : [...waiting.values()]) {
      ordered.push(table);
      waiting.delete(table.name);
    }
  }
  return ordered;
}
