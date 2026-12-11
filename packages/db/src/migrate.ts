import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getSql } from "./client.ts";

const MIGRATION_ID = "0001_init";

function statements(sqlText: string): string[] {
  return sqlText
    .split(/;\s*(?:\n|$)/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export async function migrate(): Promise<void> {
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  const applied = await sql<{ id: string }[]>`SELECT id FROM schema_migrations WHERE id = ${MIGRATION_ID}`;
  if (applied.length > 0) return;

  const file = join(dirname(fileURLToPath(import.meta.url)), "sql", "0001_init.sql");
  for (const statement of statements(readFileSync(file, "utf8"))) {
    await sql.unsafe(statement);
  }
  await sql`INSERT INTO schema_migrations (id) VALUES (${MIGRATION_ID}) ON CONFLICT (id) DO NOTHING`;
}
