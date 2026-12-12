import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getSql } from "./client.ts";

const MIGRATIONS = ["0001_init", "0002_base_url", "0003_connections", "0004_site_settings"];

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
  for (const id of MIGRATIONS) {
    const applied = await sql<{ id: string }[]>`SELECT id FROM schema_migrations WHERE id = ${id}`;
    if (applied.length > 0) continue;
    const file = join(dirname(fileURLToPath(import.meta.url)), "sql", `${id}.sql`);
    const parts = statements(readFileSync(file, "utf8"));
    await sql.begin(async (tx) => {
      for (const statement of parts) await tx.unsafe(statement);
      await tx`INSERT INTO schema_migrations (id) VALUES (${id}) ON CONFLICT (id) DO NOTHING`;
    });
  }
}
