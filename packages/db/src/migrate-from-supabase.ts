import postgres from "postgres";
import {
  emptyAvailability,
  intelligenceFromBuckets,
  statisticsFromTimeline,
  type TimelinePoint,
} from "@check-cx/domain";
import { getSql } from "./client.ts";
import { loadAvailabilityCounts, loadIntelligenceBuckets } from "./history.ts";
import { migrate } from "./migrate.ts";
import { ensureMonthRange } from "./partitions.ts";
import { availabilityFromCounts } from "./snapshots.ts";

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const sourceSchema = process.env.SOURCE_SCHEMA || "public";

if (!sourceUrl) {
  console.error("缺少 SOURCE_DATABASE_URL");
  process.exit(1);
}
if (!/^[a-z_][a-z0-9_]*$/i.test(sourceSchema)) {
  console.error("SOURCE_SCHEMA 无效");
  process.exit(1);
}

const source = postgres(sourceUrl, { max: 1 });
const target = getSql();

function asJson(value: unknown) {
  return target.json(JSON.parse(JSON.stringify(value)) as Parameters<typeof target.json>[0]);
}

async function exists(table: string): Promise<boolean> {
  const rows = await source<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = ${sourceSchema} AND table_name = ${table}
    ) AS exists
  `;
  return Boolean(rows[0]?.exists);
}

async function copyRows(table: string, columns: string[], selectSql: string): Promise<number> {
  if (!(await exists(table))) {
    console.warn(`跳过缺失表 ${sourceSchema}.${table}`);
    return 0;
  }
  const rows = await source.unsafe(selectSql);
  const size = 400;
  for (let index = 0; index < rows.length; index += size) {
    const slice = rows.slice(index, index + size);
    await target`INSERT INTO ${target(table)} ${target(slice, ...columns)} ON CONFLICT DO NOTHING`;
  }
  return rows.length;
}

async function copyPartitioned(table: "check_history" | "check_challenges", columns: string[]): Promise<number> {
  if (!(await exists(table))) return 0;
  const bounds = await source.unsafe(`SELECT min(checked_at) AS min, max(checked_at) AS max FROM ${sourceSchema}.${table}`);
  const min = bounds[0]?.min ? new Date(bounds[0].min as string) : null;
  const max = bounds[0]?.max ? new Date(bounds[0].max as string) : null;
  if (!min || !max || Number.isNaN(min.getTime()) || Number.isNaN(max.getTime())) return 0;
  await ensureMonthRange(table, min, max);

  let copied = 0;
  let lastId = 0;
  const page = 2000;
  for (;;) {
    const rows = await source.unsafe(
      `SELECT ${columns.join(", ")} FROM ${sourceSchema}.${table} WHERE id > $1 ORDER BY id ASC LIMIT $2`,
      [lastId, page],
    );
    if (rows.length === 0) break;
    await target`INSERT INTO ${target(table)} ${target(rows, ...columns)} ON CONFLICT DO NOTHING`;
    lastId = Number(rows[rows.length - 1].id);
    copied += rows.length;
    if (rows.length < page) break;
  }
  await target.unsafe(
    `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT max(id) FROM ${table}), 1))`,
  );
  return copied;
}

async function rebuildSnapshots(): Promise<void> {
  const configs = await target<
    {
      id: string;
      name: string;
      type: string;
      model: string;
      group_name: string | null;
      endpoint: string;
      enabled: boolean;
      is_maintenance: boolean;
    }[]
  >`
    SELECT c.id, c.name, c.type, m.model, c.group_name, c.endpoint, c.enabled, c.is_maintenance
    FROM check_configs c
    JOIN check_models m ON m.id = c.model_id
  `;

  for (const config of configs) {
    const points = await target<
      {
        status: string;
        latency_ms: number | null;
        ping_latency_ms: number | null;
        checked_at: Date;
        message: string | null;
      }[]
    >`
      SELECT status, latency_ms, ping_latency_ms, checked_at, message
      FROM check_history
      WHERE config_id = ${config.id}
      ORDER BY checked_at DESC
      LIMIT 60
    `;
    const timeline: TimelinePoint[] = points.map((point) => ({
      status: point.status as TimelinePoint["status"],
      latencyMs: point.latency_ms,
      pingLatencyMs: point.ping_latency_ms,
      checkedAt: new Date(point.checked_at).toISOString(),
      message: point.message ?? "",
    }));
    const latest = timeline[0] ?? null;
    await target`
      INSERT INTO check_snapshots (
        config_id, name, type, model, group_name, endpoint, enabled, is_maintenance,
        latest, timeline, statistics, availability, intelligence, updated_at
      ) VALUES (
        ${config.id}, ${config.name}, ${config.type}, ${config.model}, ${config.group_name},
        ${config.endpoint}, ${config.enabled}, ${config.is_maintenance},
        ${asJson(latest)}, ${asJson(timeline)},
        ${asJson(statisticsFromTimeline(timeline))}, ${asJson(emptyAvailability())},
        NULL, now()
      )
      ON CONFLICT (config_id) DO UPDATE SET
        name = EXCLUDED.name,
        type = EXCLUDED.type,
        model = EXCLUDED.model,
        group_name = EXCLUDED.group_name,
        endpoint = EXCLUDED.endpoint,
        enabled = EXCLUDED.enabled,
        is_maintenance = EXCLUDED.is_maintenance,
        latest = EXCLUDED.latest,
        timeline = EXCLUDED.timeline,
        statistics = EXCLUDED.statistics,
        updated_at = now()
    `;
  }

  for (const row of await loadAvailabilityCounts()) {
    await target`
      UPDATE check_snapshots
      SET availability = ${asJson(availabilityFromCounts(row))}
      WHERE config_id = ${row.configId}
    `;
  }

  const grouped = new Map<string, Array<{ difficulty: number; samples: number; passed: number }>>();
  for (const bucket of await loadIntelligenceBuckets()) {
    const list = grouped.get(bucket.configId) ?? [];
    list.push(bucket);
    grouped.set(bucket.configId, list);
  }
  for (const [configId, list] of grouped) {
    await target`
      UPDATE check_snapshots
      SET intelligence = ${asJson(intelligenceFromBuckets(list))}
      WHERE config_id = ${configId}
    `;
  }
}

async function main(): Promise<void> {
  await migrate();
  const templates = await copyRows(
    "check_request_templates",
    ["id", "name", "type", "request_header", "metadata", "created_at", "updated_at"],
    `SELECT id, name, type::text AS type, request_header, metadata, created_at, updated_at FROM ${sourceSchema}.check_request_templates`,
  );
  const models = await copyRows(
    "check_models",
    ["id", "type", "model", "template_id", "created_at", "updated_at"],
    `SELECT id, type::text AS type, model, template_id, created_at, updated_at FROM ${sourceSchema}.check_models`,
  );
  const configs = await copyRows(
    "check_configs",
    ["id", "name", "type", "model_id", "endpoint", "api_key", "enabled", "is_maintenance", "group_name", "created_at", "updated_at"],
    `SELECT id, name, type::text AS type, model_id, endpoint, api_key, COALESCE(enabled, true) AS enabled, COALESCE(is_maintenance, false) AS is_maintenance, group_name, created_at, updated_at FROM ${sourceSchema}.check_configs`,
  );
  const history = await copyPartitioned("check_history", [
    "id",
    "config_id",
    "status",
    "latency_ms",
    "ping_latency_ms",
    "checked_at",
    "message",
  ]);
  const challenges = await copyPartitioned("check_challenges", [
    "id",
    "config_id",
    "difficulty",
    "category",
    "expected_answer",
    "response_excerpt",
    "passed",
    "latency_ms",
    "checked_at",
  ]);
  const groups = await copyRows(
    "group_info",
    ["id", "group_name", "website_url", "tags", "created_at", "updated_at"],
    `SELECT id, group_name, website_url, COALESCE(tags, '') AS tags, created_at, updated_at FROM ${sourceSchema}.group_info`,
  );
  const notifications = await copyRows(
    "system_notifications",
    ["id", "message", "is_active", "level", "created_at"],
    `SELECT id, message, COALESCE(is_active, true) AS is_active, COALESCE(level, 'info') AS level, created_at FROM ${sourceSchema}.system_notifications`,
  );
  const users = await copyRows(
    "admin_users",
    ["id", "email", "role", "group_name", "is_active", "invited_at", "activated_at", "created_at", "updated_at"],
    `SELECT id, lower(email) AS email, role, group_name, COALESCE(is_active, true) AS is_active, invited_at, activated_at, created_at, updated_at FROM ${sourceSchema}.admin_users`,
  );
  await rebuildSnapshots();
  console.log(JSON.stringify({ templates, models, configs, history, challenges, groups, notifications, users }, null, 2));
  await source.end();
  await target.end();
}

main().catch(async (error: unknown) => {
  console.error(error);
  await source.end({ timeout: 1 });
  process.exit(1);
});
