import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { describeStatement } from "./migrate.ts";
test("迁移语句能识别要检查的表、索引和种子数据", () => {
  assert.deepEqual(describeStatement('CREATE TABLE IF NOT EXISTS "user" ( id text PRIMARY KEY )'), { kind: "表", name: "user" });
  assert.deepEqual(describeStatement("CREATE TABLE IF NOT EXISTS site_settings ( id smallint PRIMARY KEY )"), { kind: "表", name: "site_settings" });
  assert.deepEqual(describeStatement("CREATE INDEX IF NOT EXISTS idx_snapshots_group ON check_snapshots (group_name)"), { kind: "索引", name: "idx_snapshots_group" });
  assert.deepEqual(describeStatement("INSERT INTO runtime_settings (id) VALUES (1)"), { kind: "数据", name: "runtime_settings" });
  assert.deepEqual(describeStatement("ALTER TABLE listing_applications ADD COLUMN IF NOT EXISTS subgroup text"), { kind: "列", name: "listing_applications.subgroup" });
  assert.equal(describeStatement("DROP TABLE IF EXISTS schema_migrations"), null);
});
test("schema.sql 的每条语句都能对应到检查对象", () => {
  const sqlText = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "schema.sql"), "utf8");
  const parts = sqlText.split(/;\s*(?:\n|$)/).map((part) => part.trim()).filter(Boolean);
  assert.ok(parts.length > 0);
  for (const statement of parts) assert.ok(describeStatement(statement), statement);
});
