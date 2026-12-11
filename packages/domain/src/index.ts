export type ProviderType = "openai" | "gemini" | "anthropic";

export type HealthStatus =
  | "operational"
  | "degraded"
  | "failed"
  | "validation_failed"
  | "maintenance"
  | "error";

export type OfficialHealthStatus = "operational" | "degraded" | "down" | "unknown";

export interface TimelinePoint {
  status: HealthStatus;
  latencyMs: number | null;
  pingLatencyMs: number | null;
  checkedAt: string;
  message: string;
}

export interface ProviderStatistics {
  totalChecks: number;
  operationalCount: number;
  degradedCount: number;
  failedCount: number;
  validationFailedCount: number;
  successRate: number;
  avgLatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
}

export interface StatusSummary {
  total: number;
  operational: number;
  degraded: number;
  failed: number;
  validationFailed: number;
  maintenance: number;
  avgLatencyMs: number | null;
}

export interface ProviderStatus {
  id: string;
  name: string;
  type: string;
  model: string;
  group: string | null;
  endpoint: string;
  latest: TimelinePoint | null;
  statistics: ProviderStatistics;
  timeline: TimelinePoint[];
}

export interface StatusResponse {
  providers: ProviderStatus[];
  summary: StatusSummary;
  metadata: {
    generatedAt: string;
    pollIntervalMs: number;
    pollIntervalLabel: string;
    filters: {
      group: string | null;
      model: string | null;
    };
  };
}

export interface AvailabilityStat {
  period: "7d" | "15d" | "30d";
  totalChecks: number;
  operationalCount: number;
  availabilityPct: number | null;
}

export interface IntelligenceStat {
  totalSamples: number;
  d1PassRate: number | null;
  d2PassRate: number | null;
  d3PassRate: number | null;
  d4PassRate: number | null;
  d5PassRate: number | null;
  totalScore: number | null;
}

export interface OfficialStatus {
  status: OfficialHealthStatus;
  message: string;
  checkedAt: string;
}

export const TIMELINE_LIMIT = 60;
export const DEGRADED_THRESHOLD_MS = 6_000;
export const HEALTH_CHECK_TIMEOUT_MS = 45_000;

export const DEFAULT_POLL_INTERVAL_SECONDS = 270;
export const DEFAULT_CONCURRENCY = 30;
export const DEFAULT_RETENTION_DAYS = 30;
export const DEFAULT_OFFICIAL_STATUS_INTERVAL_SECONDS = 300;

const PERIODS = ["7d", "15d", "30d"] as const;
const INTELLIGENCE_WEIGHT: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };

export function pollIntervalLabel(seconds: number): string {
  if (seconds % 60 === 0) {
    return `${seconds / 60} 分钟`;
  }
  return `${seconds} 秒`;
}

export function clampPollIntervalSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_POLL_INTERVAL_SECONDS;
  return Math.max(15, Math.min(600, Math.round(value)));
}

export function clampConcurrency(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CONCURRENCY;
  return Math.max(1, Math.min(50, Math.round(value)));
}

export function clampRetentionDays(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_RETENTION_DAYS;
  return Math.max(7, Math.min(365, Math.round(value)));
}

export function clampOfficialIntervalSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_OFFICIAL_STATUS_INTERVAL_SECONDS;
  return Math.max(60, Math.min(3600, Math.round(value)));
}

export function emptyStatistics(): ProviderStatistics {
  return {
    totalChecks: 0,
    operationalCount: 0,
    degradedCount: 0,
    failedCount: 0,
    validationFailedCount: 0,
    successRate: 0,
    avgLatencyMs: null,
    minLatencyMs: null,
    maxLatencyMs: null,
  };
}

/** 与现有 /api/v1/status 一致：error 与 maintenance 不进入分项计数。 */
export function statisticsFromTimeline(items: TimelinePoint[]): ProviderStatistics {
  if (items.length === 0) return emptyStatistics();

  let operationalCount = 0;
  let degradedCount = 0;
  let failedCount = 0;
  let validationFailedCount = 0;
  const latencies: number[] = [];

  for (const item of items) {
    switch (item.status) {
      case "operational":
        operationalCount += 1;
        break;
      case "degraded":
        degradedCount += 1;
        break;
      case "failed":
        failedCount += 1;
        break;
      case "validation_failed":
        validationFailedCount += 1;
        break;
      default:
        break;
    }
    if (item.latencyMs !== null) latencies.push(item.latencyMs);
  }

  const successRate = Math.round(((operationalCount + degradedCount) / items.length) * 100 * 100) / 100;
  let avgLatencyMs: number | null = null;
  let minLatencyMs: number | null = null;
  let maxLatencyMs: number | null = null;
  if (latencies.length > 0) {
    avgLatencyMs = Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length);
    minLatencyMs = Math.min(...latencies);
    maxLatencyMs = Math.max(...latencies);
  }

  return {
    totalChecks: items.length,
    operationalCount,
    degradedCount,
    failedCount,
    validationFailedCount,
    successRate,
    avgLatencyMs,
    minLatencyMs,
    maxLatencyMs,
  };
}

export function presentPoint(point: TimelinePoint, isMaintenance: boolean): TimelinePoint {
  if (!isMaintenance) return point;
  return { ...point, status: "maintenance" };
}

export function summarizeProviders(
  providers: Array<Pick<ProviderStatus, "latest">>,
): StatusSummary {
  let operational = 0;
  let degraded = 0;
  let failed = 0;
  let validationFailed = 0;
  let maintenance = 0;
  const latencies: number[] = [];

  for (const provider of providers) {
    if (!provider.latest) continue;
    switch (provider.latest.status) {
      case "operational":
        operational += 1;
        break;
      case "degraded":
        degraded += 1;
        break;
      case "failed":
        failed += 1;
        break;
      case "validation_failed":
        validationFailed += 1;
        break;
      case "maintenance":
        maintenance += 1;
        break;
      default:
        break;
    }
    if (provider.latest.latencyMs !== null) latencies.push(provider.latest.latencyMs);
  }

  return {
    total: providers.length,
    operational,
    degraded,
    failed,
    validationFailed,
    maintenance,
    avgLatencyMs:
      latencies.length > 0
        ? Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length)
        : null,
  };
}

export function availabilityPct(operationalCount: number, totalChecks: number): number | null {
  if (totalChecks <= 0) return null;
  return Math.round((10000 * operationalCount) / totalChecks) / 100;
}

export function emptyAvailability(): AvailabilityStat[] {
  return PERIODS.map((period) => ({
    period,
    totalChecks: 0,
    operationalCount: 0,
    availabilityPct: null,
  }));
}

export function intelligenceFromBuckets(
  buckets: Array<{ difficulty: number; samples: number; passed: number }>,
): IntelligenceStat {
  const rates: Record<number, number | null> = { 1: null, 2: null, 3: null, 4: null, 5: null };
  let totalSamples = 0;
  let weightedPassed = 0;
  let weightedSamples = 0;

  for (const bucket of buckets) {
    totalSamples += bucket.samples;
    rates[bucket.difficulty] =
      bucket.samples >= 5 ? Math.round((10000 * bucket.passed) / bucket.samples) / 100 : null;
    const weight = INTELLIGENCE_WEIGHT[bucket.difficulty];
    if (bucket.samples >= 5 && weight) {
      weightedPassed += weight * bucket.passed;
      weightedSamples += weight * bucket.samples;
    }
  }

  return {
    totalSamples,
    d1PassRate: rates[1],
    d2PassRate: rates[2],
    d3PassRate: rates[3],
    d4PassRate: rates[4],
    d5PassRate: rates[5],
    totalScore: weightedSamples === 0 ? null : Math.round((10000 * weightedPassed) / weightedSamples) / 100,
  };
}

export interface RequestTemplateShape {
  type: ProviderType;
  requestHeader?: Record<string, string> | null;
  metadata?: Record<string, unknown> | null;
}

export interface ResolvedCheckTarget {
  id: string;
  name: string;
  type: ProviderType;
  model: string;
  endpoint: string;
  apiKey: string;
  groupName: string | null;
  isMaintenance: boolean;
  requestHeaders: Record<string, string> | null;
  metadata: Record<string, unknown> | null;
}

export function mergeTemplate(
  template: RequestTemplateShape | null,
): Pick<ResolvedCheckTarget, "requestHeaders" | "metadata"> {
  return {
    requestHeaders: template?.requestHeader ?? null,
    metadata: template?.metadata ?? null,
  };
}

export function typesMatch(configType: string, modelType: string, templateType?: string | null): boolean {
  if (configType !== modelType) return false;
  if (templateType && templateType !== modelType) return false;
  return true;
}

export type Role = "admin" | "member";

export interface Actor {
  id: string;
  email: string;
  role: Role;
  groupName: string | null;
}

export function canManageGroup(actor: Actor, groupName: string | null): boolean {
  if (actor.role === "admin") return true;
  return Boolean(groupName) && actor.groupName === groupName;
}

export function pushTimeline(existing: TimelinePoint[], point: TimelinePoint): TimelinePoint[] {
  return [point, ...existing].slice(0, TIMELINE_LIMIT);
}

export function isProviderType(value: string): value is ProviderType {
  return value === "openai" || value === "gemini" || value === "anthropic";
}
