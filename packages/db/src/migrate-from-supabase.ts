import postgres from "postgres";
import {
  connectionNameFromConfigs,
  emptyAvailability,
  inferApiStyle,
  intelligenceFromBuckets,
  isProviderType,
  monitoredModelName,
  normalizeBaseURL,
  type ApiStyle,
  type ProviderType,
  type TimelinePoint,
  statisticsFromTimeline,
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

async function copyPartitioned(
  table: "check_history" | "check_challenges",
  columns: string[],
  configIds?: Map<string, string>,
): Promise<number> {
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
    const prepared = configIds
      ? rows.map((row) => ({
          ...row,
          config_id: configIds.get(String(row.config_id)) ?? row.config_id,
        }))
      : rows;
    await target`INSERT INTO ${target(table)} ${target(prepared, ...columns)} ON CONFLICT DO NOTHING`;
    lastId = Number(rows[rows.length - 1].id);
    copied += rows.length;
    if (rows.length < page) break;
  }
  await target.unsafe(
    `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT max(id) FROM ${table}), 1))`,
  );
  return copied;
}

type PreparedConfig = {
  id: string;
  name: string;
  type: ProviderType;
  model_id: string;
  model: string;
  endpoint: string;
  api_style: ApiStyle;
  api_key: string;
  enabled: boolean;
  is_maintenance: boolean;
  group_name: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

function groupKey(row: PreparedConfig): string {
  return [row.type, row.api_style, row.endpoint, row.api_key, row.group_name ?? ""].join("\u0000");
}

function timeOf(value: Date | string): number {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

async function copyConfigs(): Promise<{ configs: number; connections: number; configIds: Map<string, string> }> {
  const configIds = new Map<string, string>();
  if (!(await exists("check_configs"))) {
    console.warn(`跳过缺失表 ${sourceSchema}.check_configs`);
    return { configs: 0, connections: 0, configIds };
  }
  const rows = await source.unsafe(
    `SELECT c.id, c.name, c.type::text AS type, c.model_id, m.model, c.endpoint, c.api_key, COALESCE(c.enabled, true) AS enabled, COALESCE(c.is_maintenance, false) AS is_maintenance, c.group_name, c.created_at, c.updated_at FROM ${sourceSchema}.check_configs c JOIN ${sourceSchema}.check_models m ON m.id = c.model_id`,
  );
  const prepared: PreparedConfig[] = rows.map((row) => {
    const type = String(row.type ?? "");
    if (!isProviderType(type)) throw new Error(`配置 ${String(row.id)} 的类型无效`);
    const style = inferApiStyle(type, String(row.endpoint ?? ""));
    let endpoint: string;
    try {
      endpoint = normalizeBaseURL(type, String(row.endpoint ?? ""), style);
    } catch (error) {
      const message = error instanceof Error ? error.message : "无效";
      throw new Error(`配置 ${String(row.id)} 的地址无法转换：${message}`);
    }
    return {
      id: String(row.id),
      name: String(row.name ?? ""),
      type,
      model_id: String(row.model_id),
      model: String(row.model ?? ""),
      endpoint,
      api_style: style,
      api_key: String(row.api_key ?? ""),
      enabled: Boolean(row.enabled),
      is_maintenance: Boolean(row.is_maintenance),
      group_name: row.group_name == null || row.group_name === "" ? null : String(row.group_name),
      created_at: row.created_at as Date | string,
      updated_at: row.updated_at as Date | string,
    };
  });
  prepared.sort((left, right) => timeOf(left.created_at) - timeOf(right.created_at) || left.id.localeCompare(right.id));
  const groups = new Map<string, PreparedConfig[]>();
  for (const row of prepared) {
    const list = groups.get(groupKey(row)) ?? [];
    list.push(row);
    groups.set(groupKey(row), list);
  }

  const connectionRows: Array<Record<string, unknown>> = [];
  const configRows: Array<Record<string, unknown>> = [];
  for (const group of groups.values()) {
    const head = group[0];
    const found = await target<{ id: string }[]>`
      SELECT id FROM check_connections
      WHERE type = ${head.type}
        AND api_style = ${head.api_style}
        AND endpoint = ${head.endpoint}
        AND api_key = ${head.api_key}
        AND group_name IS NOT DISTINCT FROM ${head.group_name}
      LIMIT 1
    `;
    let connectionId = found[0]?.id;
    if (!connectionId) {
      connectionId = crypto.randomUUID();
      connectionRows.push({
        id: connectionId,
        name: connectionNameFromConfigs(group) || head.name || head.model,
        type: head.type,
        api_style: head.api_style,
        endpoint: head.endpoint,
        api_key: head.api_key,
        group_name: head.group_name,
        enabled: group.some((row) => row.enabled),
        is_maintenance: group.every((row) => row.is_maintenance),
        created_at: head.created_at,
        updated_at: group[group.length - 1]?.updated_at ?? head.updated_at,
      });
    }
    const kept = new Map<string, PreparedConfig>();
    for (const row of group) {
      const previous = kept.get(row.model_id);
      if (!previous) {
        kept.set(row.model_id, row);
        configIds.set(row.id, row.id);
      } else {
        configIds.set(row.id, previous.id);
      }
    }
    for (const row of kept.values()) {
      configRows.push({
        id: row.id,
        connection_id: connectionId,
        model_id: row.model_id,
        enabled: row.enabled,
        created_at: row.created_at,
        updated_at: row.updated_at,
      });
    }
  }

  const size = 400;
  for (let index = 0; index < connectionRows.length; index += size) {
    const slice = connectionRows.slice(index, index + size);
    await target`INSERT INTO ${target("check_connections")} ${target(slice, "id", "name", "type", "api_style", "endpoint", "api_key", "group_name", "enabled", "is_maintenance", "created_at", "updated_at")} ON CONFLICT DO NOTHING`;
  }
  for (let index = 0; index < configRows.length; index += size) {
    const slice = configRows.slice(index, index + size);
    await target`INSERT INTO ${target("check_configs")} ${target(slice, "id", "connection_id", "model_id", "enabled", "created_at", "updated_at")} ON CONFLICT DO NOTHING`;
  }
  return { configs: configRows.length, connections: connectionRows.length, configIds };
}

async function rebuildSnapshots(): Promise<void> {
  const configs = await target<
    {
      id: string;
      connection_name: string;
      type: string;
      model: string;
      group_name: string | null;
      endpoint: string;
      enabled: boolean;
      is_maintenance: boolean;
    }[]
  >`
    SELECT c.id, conn.name AS connection_name, conn.type, m.model, conn.group_name, conn.endpoint,
      (conn.enabled AND c.enabled) AS enabled, conn.is_maintenance
    FROM check_configs c
    JOIN check_connections conn ON conn.id = c.connection_id
    JOIN check_models m ON m.id = c.model_id
  `;

  for (const config of configs) {
    const displayName = monitoredModelName(config.connection_name, config.model);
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
        ${config.id}, ${displayName}, ${config.type}, ${config.model}, ${config.group_name},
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
  const imported = await copyConfigs();
  const history = await copyPartitioned(
    "check_history",
    ["id", "config_id", "status", "latency_ms", "ping_latency_ms", "checked_at", "message"],
    imported.configIds,
  );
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
  ], imported.configIds);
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
  console.log(JSON.stringify({
    templates,
    models,
    connections: imported.connections,
    configs: imported.configs,
    history,
    challenges,
    groups,
    notifications,
    users,
  }, null, 2));
  await source.end();
  await target.end();
}

main().catch(async (error: unknown) => {
  console.error(error);
  await source.end({ timeout: 1 });
  process.exit(1);
});
