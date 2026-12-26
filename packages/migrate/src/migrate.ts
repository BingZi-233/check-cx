import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getSql } from "@check-cx/db";
import { parseInitialAdminEmail } from "./initial-admin.ts";
const SCHEMA_LOCK_ID = 7481903216054321n;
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
    await conn`SELECT pg_advisory_lock(${SCHEMA_LOCK_ID})`;
    const file = join(dirname(fileURLToPath(import.meta.url)), "schema.sql");
    const parts = statements(readFileSync(file, "utf8"));
    await sql.begin(async (tx) => {
      for (const statement of parts) await tx.unsafe(statement);
      await tx`DROP TABLE IF EXISTS schema_migrations`;
    });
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
      await conn`SELECT pg_advisory_unlock(${SCHEMA_LOCK_ID})`;
    } finally {
      conn.release();
    }
  }
}
