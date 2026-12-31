import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getSql } from "@check-cx/db";
import { parseInitialAdminEmail } from "./initial-admin.ts";
const SCHEMA_LOCK_ID = 7481903216054321n;
const SEED_TABLES = new Set(["runtime_settings", "data_revision", "site_settings"]);
type StatementTarget = { kind: "表" | "索引" | "数据" | "列"; name: string };
type Tx = {
  (strings: TemplateStringsArray, ...values: unknown[]): Promise<Record<string, unknown>[]>;
  unsafe: (query: string) => Promise<Record<string, unknown>[]>;
};
function statements(sqlText: string): string[] {
  return sqlText
    .split(/;\s*(?:\n|$)/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
export function describeStatement(statement: string): StatementTarget | null {
  const table = statement.match(/^CREATE TABLE IF NOT EXISTS (?:"([^"]+)"|([A-Za-z_][\w]*))/i);
  if (table) return { kind: "表", name: table[1] || table[2] };
  const index = statement.match(/^CREATE INDEX IF NOT EXISTS ([A-Za-z_][\w]*)/i);
  if (index) return { kind: "索引", name: index[1] };
  const insert = statement.match(/^INSERT INTO ([A-Za-z_][\w]*)/i);
  if (insert) return { kind: "数据", name: insert[1] };
  const column = statement.match(/^ALTER TABLE ([A-Za-z_][\w]*) ADD COLUMN IF NOT EXISTS ([A-Za-z_][\w]*)/i);
  if (column) return { kind: "列", name: `${column[1]}.${column[2]}` };
  return null;
}
async function relationExists(tx: Tx, name: string): Promise<boolean> {
  const ident = name === "user" ? 'public."user"' : `public.${name}`;
  const [row] = await tx`SELECT to_regclass(${ident}) IS NOT NULL AS present`;
  return Boolean(row?.present);
}
async function seedExists(tx: Tx, table: string): Promise<boolean> {
  if (!SEED_TABLES.has(table)) throw new Error(`未知种子表 ${table}`);
  const [row] = await tx.unsafe(`SELECT EXISTS (SELECT 1 FROM ${table} WHERE id = 1) AS present`);
  return Boolean(row?.present);
}
async function columnExists(tx: Tx, target: string): Promise<boolean> {
  const [table, column] = target.split(".");
  const [row] = await tx`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${table} AND column_name = ${column}) AS present`;
  return Boolean(row?.present);
}
async function alreadyPresent(tx: Tx, target: StatementTarget): Promise<boolean> {
  if (target.kind === "数据") return seedExists(tx, target.name);
  if (target.kind === "列") return columnExists(tx, target.name);
  return relationExists(tx, target.name);
}
function resultLabel(target: StatementTarget, existed: boolean): string {
  if (target.kind === "数据") return existed ? "已存在" : "已写入";
  if (target.kind === "列") return existed ? "已存在" : "已添加";
  return existed ? "已存在" : "已创建";
}
export async function migrate(): Promise<void> {
  const sql = getSql();
  const conn = await sql.reserve();
  try {
    await conn`SELECT pg_advisory_lock(${SCHEMA_LOCK_ID})`;
    const file = join(dirname(fileURLToPath(import.meta.url)), "schema.sql");
    const parts = statements(readFileSync(file, "utf8"));
    console.log("[migrate] 开始检查数据库结构");
    await sql.begin(async (tx) => {
      for (const statement of parts) {
        const target = describeStatement(statement);
        const existed = target ? await alreadyPresent(tx as Tx, target) : false;
        await tx.unsafe(statement);
        if (target) console.log(`[migrate] 检查${target.kind} ${target.name}：${resultLabel(target, existed)}`);
      }
      const hadMigrations = await relationExists(tx as Tx, "schema_migrations");
      await tx`DROP TABLE IF EXISTS schema_migrations`;
      console.log(hadMigrations ? "[migrate] 检查表 schema_migrations：已删除" : "[migrate] 检查表 schema_migrations：不存在，跳过");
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
