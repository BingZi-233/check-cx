import { DEGRADED_THRESHOLD_MS, HEALTH_CHECK_TIMEOUT_MS, type HealthStatus, type OfficialHealthStatus, type OfficialStatus } from "@check-cx/domain";
import type { BoardRow, TrendPeriod } from "@/components/status/types";
export interface FleetTick { id: string; name: string; model: string; group: string; status: HealthStatus; latencyMs: number | null; silent: boolean; }
export const UNGROUPED = "";
export function decodeGroupName(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
export function groupPath(key: string) {
  if (!key) return "/group/__ungrouped__";
  const segment = key === "__ungrouped__" || key === "." || key === ".." || key.startsWith("~") ? `~${key}` : key;
  return `/group/${encodeURIComponent(segment)}`;
}
export const STATUS_ORDER: HealthStatus[] = ["operational", "degraded", "failed", "validation_failed", "maintenance", "error"];
export const STATUS_LABEL: Record<HealthStatus, string> = { operational: "正常", degraded: "偏慢", failed: "失败", validation_failed: "未通过校验", maintenance: "暂停", error: "中断" };
export const STATUS_SURFACE: Record<HealthStatus, string> = { operational: "bg-status-operational", degraded: "bg-status-degraded", failed: "bg-status-failed", validation_failed: "bg-status-validation", maintenance: "bg-status-maintenance", error: "bg-status-error" };
const LATENCY_MIN_MS = 100;
const LATENCY_MAX_MS = HEALTH_CHECK_TIMEOUT_MS;
const clock = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const stamp = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
export function statusOf(row: BoardRow): HealthStatus { return row.isMaintenance ? "maintenance" : row.latest?.status ?? "error"; }
export function groupKey(name: string | null): string { return name?.trim() || UNGROUPED; }
export function groupLabel(name: string | null): string { return name?.trim() || "未分组"; }
export function connectionGroupLabel(subgroup: string | null, groupName: string | null): string { return subgroup?.trim() || groupLabel(groupName); }
export function rowDomId(configId: string): string { return `row-${configId}`; }
export function latencyRatio(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  const logMin = Math.log(LATENCY_MIN_MS);
  const logMax = Math.log(LATENCY_MAX_MS);
  const clamped = Math.min(LATENCY_MAX_MS, Math.max(LATENCY_MIN_MS, ms));
  return (Math.log(clamped) - logMin) / (logMax - logMin);
}
export const DEGRADED_RATIO = latencyRatio(DEGRADED_THRESHOLD_MS);
export function formatLatency(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  return `${seconds.toFixed(seconds >= 10 ? 1 : 2)} s`;
}
export function formatLatencyCompact(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
export function latencySummary(samples: Array<number | null | undefined>): string | null {
  const sorted = samples.filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const pick = (quantile: number) => {
    if (sorted.length === 1) return sorted[0];
    const pos = (sorted.length - 1) * quantile;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  return `中位 ${formatLatencyCompact(pick(0.5))} · P90 ${formatLatencyCompact(pick(0.9))}`;
}
export function formatPct(value: number | null): string { return value == null ? "—" : `${value.toFixed(2)}%`; }
function formatTime(iso: string, formatter: Intl.DateTimeFormat): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : formatter.format(date);
}
export function formatClock(iso: string): string { return formatTime(iso, clock); }
export function formatStamp(iso: string): string { return formatTime(iso, stamp); }
export function clip(text: string, max = 80): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}
export function tagList(tags: string): string[] { return tags.split(",").map((tag) => tag.trim()).filter(Boolean); }
export function availabilityOf(row: BoardRow, period: TrendPeriod): number | null { return row.availability.find((item) => item.period === period)?.availabilityPct ?? null; }
export function availabilityTone(value: number): "operational" | "degraded" | "failed" { return value >= 99 ? "operational" : value >= 95 ? "degraded" : "failed"; }
export function meanAvailability(rows: BoardRow[], period: TrendPeriod): number | null {
  const values = rows.map((row) => availabilityOf(row, period)).filter((value): value is number => value != null);
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100;
}
export function groupMetrics(rows: BoardRow[], period: TrendPeriod) {
  const samples = rows.map((row) => row.statistics.avgLatencyMs).filter((value): value is number => value != null && Number.isFinite(value) && value > 0);
  return { ...summarize(rows), availability: meanAvailability(rows, period), latency: samples.length ? samples.reduce((sum, value) => sum + value, 0) / samples.length : null, latest: latestCheckedAt(rows) };
}
export function summarize(rows: BoardRow[]) {
  let answering = 0, paused = 0, anomaly = 0;
  for (const row of rows) {
    const status = statusOf(row);
    if (status === "operational" || status === "degraded") answering += 1;
    else if (status === "maintenance") paused += 1;
    else anomaly += 1;
  }
  return { total: rows.length, answering, paused, anomaly };
}
export function countStatuses(rows: BoardRow[]): Map<HealthStatus, number> {
  const counts = new Map<HealthStatus, number>();
  for (const row of rows) {
    const status = statusOf(row);
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  return counts;
}
export function latestCheckedAt(rows: BoardRow[]): string | null {
  let best = 0;
  let iso: string | null = null;
  for (const row of rows) {
    const at = row.latest?.checkedAt;
    if (!at) continue;
    const time = Date.parse(at);
    if (Number.isNaN(time) || time <= best) continue;
    best = time;
    iso = at;
  }
  return iso;
}
export function isFailureStatus(status: HealthStatus): boolean {
  return status === "failed" || status === "error" || status === "validation_failed";
}
export function ticksFromRows(rows: BoardRow[]): FleetTick[] {
  return rows.map((row) => {
    const status = statusOf(row);
    const latencyMs = row.latest?.latencyMs ?? null;
    const silent = isFailureStatus(status) || row.latest == null || latencyMs == null;
    return { id: row.configId, name: `${connectionGroupLabel(row.subgroup, row.groupName)} / ${row.model}`, model: row.model, group: groupLabel(row.groupName), status, latencyMs, silent };
  });
}
export type OfficialProviderId = "openai" | "anthropic";
export interface OfficialReadout {
  id: OfficialProviderId;
  name: string;
  href: string;
  status: OfficialHealthStatus;
  label: string;
  message: string;
  checkedAt: string | null;
}
const OFFICIAL_PROVIDERS: Array<{ id: OfficialProviderId; name: string; href: string }> = [
  { id: "openai", name: "OpenAI", href: "https://status.openai.com/" },
  { id: "anthropic", name: "Anthropic", href: "https://status.claude.com/" },
];
const OFFICIAL_LABEL: Record<OfficialHealthStatus, string> = { operational: "正常", degraded: "降级", down: "中断", unknown: "未知" };
function visitorOfficialMessage(row: OfficialStatus | undefined): string {
  if (!row) return "还没有官方状态。";
  const text = row.message.trim();
  if (/^all systems operational$/i.test(text)) return "所有系统正常运行";
  if (text === "检查超时" || text === "检查失败" || /^HTTP \d+$/i.test(text)) return "暂时读不到官方状态。";
  return text;
}
export function officialReadouts(official: Record<string, OfficialStatus>): OfficialReadout[] {
  return OFFICIAL_PROVIDERS.map((provider) => {
    const row = official[provider.id];
    const status = row?.status ?? "unknown";
    return {
      id: provider.id,
      name: provider.name,
      href: provider.href,
      status,
      label: OFFICIAL_LABEL[status],
      message: visitorOfficialMessage(row),
      checkedAt: row?.checkedAt ?? null,
    };
  });
}
