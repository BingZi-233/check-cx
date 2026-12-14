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

export interface RequestTemplateShape {
  type: ProviderType;
  requestHeader?: Record<string, string> | null;
  metadata?: Record<string, unknown> | null;
}

export type ApiStyle = "openai-completions" | "openai-responses" | "chat" | "native";

export const API_STYLES: Record<ProviderType, readonly ApiStyle[]> = {
  openai: ["openai-completions", "openai-responses"],
  anthropic: ["native"],
  gemini: ["native", "chat"],
};

export interface ResolvedCheckTarget {
  id: string;
  name: string;
  type: ProviderType;
  model: string;
  endpoint: string;
  apiStyle: ApiStyle;
  apiKey: string;
  groupName: string | null;
  subgroup: string | null;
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

export function defaultApiStyle(type: ProviderType): ApiStyle {
  if (type === "openai") return "openai-completions";
  return "native";
}

/** 旧数据里的 chat / responses 仍可读，保存时收成现在的协议名。 */
export function canonicalApiStyle(type: ProviderType, style: string): ApiStyle | null {
  if (type === "openai") {
    if (style === "chat" || style === "openai-completions") return "openai-completions";
    if (style === "responses" || style === "openai-responses") return "openai-responses";
    return null;
  }
  if ((API_STYLES[type] as readonly string[]).includes(style)) return style as ApiStyle;
  return null;
}

export function isApiStyleFor(type: ProviderType, style: string): style is ApiStyle {
  return canonicalApiStyle(type, style) !== null;
}

const LEGACY_ENDPOINT_SUFFIX =
  /\/(?:chat\/completions|responses|messages|models\/[^/:]+:(?:generateContent|streamGenerateContent))$/;

/** 从旧的完整请求地址推断接口。已经是 baseURL 时不要再调用。 */
export function inferApiStyle(type: ProviderType, endpoint: string): ApiStyle {
  const path = endpoint.trim().split(/[?#]/)[0].replace(/\/+$/, "");
  if (type === "openai") return /\/responses$/.test(path) ? "openai-responses" : "openai-completions";
  if (type === "anthropic") return "native";
  return /\/models\/[^/:]+:(?:generateContent|streamGenerateContent)$/.test(path) ? "native" : "chat";
}

function versionPath(type: ProviderType, apiStyle: ApiStyle): string {
  if (type === "gemini") return apiStyle === "chat" ? "/v1beta/openai" : "/v1beta";
  return "/v1";
}

export function normalizeBaseURL(type: ProviderType, input: string, apiStyle: ApiStyle = defaultApiStyle(type)): string {
  if (!isProviderType(type)) throw new Error("提供商类型无效");
  if (!isApiStyleFor(type, apiStyle)) throw new Error("接口与提供商类型不匹配");
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Base URL 不能为空");
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Base URL 格式无效");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Base URL 必须使用 http 或 https");
  }
  let path = url.pathname.replace(/\/+$/, "");
  path = path.replace(LEGACY_ENDPOINT_SUFFIX, "").replace(/\/+$/, "");
  if (path === "") path = versionPath(type, apiStyle);
  return `${url.origin}${path}${url.search}`;
}

function withoutModelSuffix(name: string, model: string): string {
  const trimmed = name.trim();
  const id = model.trim();
  if (!trimmed) return "";
  if (!id) return trimmed;
  const suffix = ` / ${id}`;
  if (!trimmed.endsWith(suffix)) return trimmed;
  const prefix = trimmed.slice(0, -suffix.length).trim();
  return prefix || trimmed;
}

/** 同一连接的旧配置名：去掉「 / 模型」后若一致就用它，否则用第一条去掉后缀后的名称。调用方按创建时间排好序。 */
export function connectionNameFromConfigs(rows: Array<{ name: string; model: string }>): string {
  const labeled = rows
    .map((row) => ({ raw: row.name.trim(), stripped: withoutModelSuffix(row.name, row.model) }))
    .filter((row) => row.raw || row.stripped);
  if (labeled.length === 0) return "";
  const stripped = labeled.map((row) => row.stripped).filter(Boolean);
  if (new Set(stripped).size === 1) return stripped[0] ?? labeled[0].raw;
  return stripped[0] || labeled[0].raw;
}

/** 面板上一个被检测模型的显示名。 */
export function monitoredModelName(connectionName: string, model: string): string {
  const name = connectionName.trim();
  const id = model.trim();
  if (!name) return id;
  if (!id) return name;
  if (name === id || name.endsWith(` / ${id}`)) return name;
  return `${name} / ${id}`;
}

export {
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_TITLE,
  SITE_DESCRIPTION_MAX,
  SITE_FOOTER_LINKS_MAX,
  SITE_FOOTER_TEXT_MAX,
  SITE_IMAGE_MAX_BYTES,
  SITE_IMAGE_MIMES,
  SITE_LINK_TEXT_MAX,
  SITE_TITLE_MAX,
  SITE_URL_MAX,
  acceptSiteImage,
  isSiteImageMime,
  parseFooterLinks,
  parsePublicHttpUrl,
  parseSiteDescription,
  parseSiteFooterText,
  parseSiteTitle,
  parseThemeColor,
  readFooterLinks,
  siteImageTypesMatch,
  sniffSiteImage,
  themeForeground,
} from "./site.ts";
export type { SiteFooterLink, SiteImageMime } from "./site.ts";
export { templatesFromCatalog } from "./catalog-import.ts";
export type { CatalogTemplate } from "./catalog-import.ts";
export { templateBundle, templatesFromBundle } from "./template-bundle.ts";
export type { TemplateBundleItem } from "./template-bundle.ts";
export {
  DEFAULT_VISIT_LIMITS,
  VISIT_CHUNK_DAYS,
  VISIT_OFFSET_MINUTES,
  VISIT_PERIODS,
  VISIT_RANK_LIMIT,
  addISODays,
  chartVisitDays,
  clampVisitDays,
  fillVisitDays,
  isPublicVisitPath,
  mergeVisitSlices,
  parseVisitPeriod,
  readGraphqlError,
  readVisitLimits,
  readVisitSlice,
  splitInclusiveDates,
  visitPeriodDays,
  zonedISODate,
} from "./visits.ts";
export type { VisitDay, VisitPeriod, VisitQueryLimits, VisitRank, VisitSlice } from "./visits.ts";
export { analyticsSiteForHost, analyticsSites, normalizeAnalyticsConfig, resolveAnalyticsConfig } from "./analytics-sites.ts";
export type { AnalyticsBeaconSite, AnalyticsConfig } from "./analytics-sites.ts";
