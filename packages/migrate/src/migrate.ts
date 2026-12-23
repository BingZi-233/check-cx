import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getSql } from "@check-cx/db";
import { parseInitialAdminEmail } from "./initial-admin.ts";

const MIGRATIONS = ["0001_init", "0002_base_url", "0003_connections", "0004_site_settings", "0005_remove_intelligence", "0006_connection_subgroup", "0007_config_template", "0008_cloudflare_settings", "0009_admins_only", "0010_openai_protocols", "0011_openai_api_style_check", "0012_site_maintenance", "0013_umami_settings", "0014_umami_scripts", "0015_connection_name_to_subgroup", "0016_strip_bate_query", "0017_connection_request_query"];
const MIGRATION_LOCK_ID = 7481903216054321n;

function statements(sqlText: string): string[] {
  return sqlText
    .split(/;\s*(?:\n|$)/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export async function migrate(): Promise<void> {
  const sql = getSql();
  const conn = await sql.reserve();
  try {
    await conn`SELECT pg_advisory_lock(${MIGRATION_LOCK_ID})`;
    const [{ exists }] = await sql<{ exists: boolean }[]>`SELECT to_regclass('schema_migrations') IS NOT NULL AS exists`;
    if (!exists) {
      await sql`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          id text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        )
      `;
    }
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
    const email = parseInitialAdminEmail(process.env.INITIAL_ADMIN_EMAIL);
    if (email) {
      const inserted = await sql<{ email: string }[]>`
        INSERT INTO admin_users (email, role, is_active)
        VALUES (${email}, 'admin', true)
        ON CONFLICT (email) DO NOTHING
        RETURNING email
      `;
      if (inserted.length > 0) console.log(`[migrate] 已邀请初始管理员 ${email}`);
    }
  } finally {
    try {
      await conn`SELECT pg_advisory_unlock(${MIGRATION_LOCK_ID})`;
    } finally {
      conn.release();
    }
  }
}
