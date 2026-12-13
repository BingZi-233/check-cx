import { getSql } from "./client.ts";

const TABLES = new Set(["check_history", "check_challenges"]);

function monthBounds(instant: Date): { nameSuffix: string; from: string; to: string } {
  const start = new Date(Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth(), 1));
  const end = new Date(Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth() + 1, 1));
  const month = String(start.getUTCMonth() + 1).padStart(2, "0");
  return {
    nameSuffix: `y${start.getUTCFullYear()}m${month}`,
    from: start.toISOString(),
    to: end.toISOString(),
  };
}

export async function ensureMonthPartition(
  table: "check_history" | "check_challenges",
  instant: Date,
): Promise<void> {
  if (!TABLES.has(table)) throw new Error(`未知分区表 ${table}`);
  const { nameSuffix, from, to } = monthBounds(instant);
  const partition = `${table}_${nameSuffix}`;
  const sql = getSql();
  await sql.unsafe(
    `CREATE TABLE IF NOT EXISTS ${partition} PARTITION OF ${table} FOR VALUES FROM ('${from}') TO ('${to}')`,
  );
}

export async function ensureMonthRange(
  table: "check_history" | "check_challenges",
  from: Date,
  to: Date,
): Promise<void> {
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
  while (cursor <= end) {
    await ensureMonthPartition(table, cursor);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
}

export async function dropExpiredPartitions(
  table: "check_history" | "check_challenges",
  cutoff: Date,
): Promise<number> {
  const sql = getSql();
  const rows = await sql<{ relname: string; bound: string }[]>`
    SELECT c.relname AS relname, pg_get_expr(c.relpartbound, c.oid) AS bound
    FROM pg_class c
    JOIN pg_inherits i ON i.inhrelid = c.oid
    JOIN pg_class parent ON parent.oid = i.inhparent
    WHERE parent.relname = ${table}
  `;
  let dropped = 0;
  for (const row of rows) {
    const match = row.bound.match(/TO \('([^']+)'\)/);
    if (!match) continue;
    if (new Date(match[1]).getTime() > cutoff.getTime()) continue;
    await sql`DROP TABLE ${sql(row.relname)}`;
    dropped += 1;
  }
  return dropped;
}
