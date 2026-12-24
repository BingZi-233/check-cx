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

export const RUNTIME_LIMITS = {
  pollIntervalSeconds: { min: 15, max: 600 },
  concurrency: { min: 1, max: 50 },
  retentionDays: { min: 7, max: 365 },
  officialStatusIntervalSeconds: { min: 60, max: 3600 },
} as const;

export function clampPollIntervalSeconds(value: number): number {
  return clamp(value, DEFAULT_POLL_INTERVAL_SECONDS, RUNTIME_LIMITS.pollIntervalSeconds);
}

export function clampConcurrency(value: number): number {
  return clamp(value, DEFAULT_CONCURRENCY, RUNTIME_LIMITS.concurrency);
}

export function clampRetentionDays(value: number): number {
  return clamp(value, DEFAULT_RETENTION_DAYS, RUNTIME_LIMITS.retentionDays);
}

export function clampOfficialIntervalSeconds(value: number): number {
  return clamp(value, DEFAULT_OFFICIAL_STATUS_INTERVAL_SECONDS, RUNTIME_LIMITS.officialStatusIntervalSeconds);
}

function clamp(value: number, fallback: number, { min, max }: { min: number; max: number }): number {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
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
  const stats = emptyStatistics();
  stats.totalChecks = items.length;
  if (!items.length) return stats;
  let sum = 0;
  let count = 0;
  for (const { status, latencyMs } of items) {
    if (status === "operational") stats.operationalCount++;
    else if (status === "degraded") stats.degradedCount++;
    else if (status === "failed") stats.failedCount++;
    else if (status === "validation_failed") stats.validationFailedCount++;
    if (latencyMs === null) continue;
    count++;
    sum += latencyMs;
    stats.minLatencyMs = Math.min(stats.minLatencyMs ?? latencyMs, latencyMs);
    stats.maxLatencyMs = Math.max(stats.maxLatencyMs ?? latencyMs, latencyMs);
  }
  stats.successRate = Math.round(((stats.operationalCount + stats.degradedCount) / items.length) * 100 * 100) / 100;
  stats.avgLatencyMs = count ? Math.round(sum / count) : null;
  return stats;
}

export function presentPoint(point: TimelinePoint, isMaintenance: boolean): TimelinePoint {
  if (!isMaintenance) return point;
  return { ...point, status: "maintenance" };
}

export function summarizeProviders(
  providers: Array<Pick<ProviderStatus, "latest">>,
): StatusSummary {
  const summary: StatusSummary = {
    total: providers.length,
    operational: 0,
    degraded: 0,
    failed: 0,
    validationFailed: 0,
    maintenance: 0,
    avgLatencyMs: null,
  };
  let sum = 0;
  let count = 0;
  for (const { latest } of providers) {
    if (!latest) continue;
    const { status, latencyMs } = latest;
    if (status === "validation_failed") summary.validationFailed++;
    else if (status === "operational" || status === "degraded" || status === "failed" || status === "maintenance") {
      summary[status]++;
    }
    if (latencyMs === null) continue;
    sum += latencyMs;
    count++;
  }
  summary.avgLatencyMs = count ? Math.round(sum / count) : null;
  return summary;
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
  requestQuery: string | null;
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

export type Role = "admin";

export interface Actor {
  id: string;
  email: string;
  role: Role;
  groupName: string | null;
}

export function canManageGroup(actor: Actor, _groupName: string | null): boolean {
  return actor.role === "admin";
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

function privateIPv4(a: number, b: number, c: number, d: number): boolean {
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 168 && b === 63 && c === 129 && d === 16) || // Azure 平台虚拟地址
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && ((c === 0 && d !== 9 && d !== 10) || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113);
}

// domain 也用于浏览器。用 URL 统一 IPv6 的大小写、零压缩和点分十进制尾部。
export function isPrivateAddress(address: string): boolean {
  if (!address.includes(":")) {
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(address)) return false;
    const [a, b, c, d] = address.split(".").map(Number);
    return privateIPv4(a, b, c, d);
  }

  const raw = address.replace(/^\[|\]$/g, "").split("%")[0];
  let ip: string;
  try {
    ip = new URL(`http://[${raw}]`).hostname.slice(1, -1);
  } catch {
    return true;
  }
  // IPv4 兼容、映射和 NAT64 地址也必须检查内嵌的 IPv4。
  const embedded = /^(?:::|::ffff:|64:ff9b::)([a-f0-9]+):([a-f0-9]+)$/.exec(ip);
  if (embedded) {
    const high = Number.parseInt(embedded[1], 16);
    const low = Number.parseInt(embedded[2], 16);
    return privateIPv4(high >> 8, high & 255, low >> 8, low & 255);
  }
  const first = Number.parseInt(ip.split(":")[0], 16);
  return ip.startsWith("::") || ip.startsWith("64:ff9b:") || ip.startsWith("100::") ||
    ip.startsWith("2001:db8:") || ip.startsWith("2001:2:") ||
    (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 ||
    (first & 0xffc0) === 0xfec0 || (first & 0xff00) === 0xff00;
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  return isPrivateAddress(host) || /(^|\.)(localhost|local|internal)$/.test(host) ||
    host === "metadata" || host === "metadata.google";
}

export function parseProviderURL(input: string): URL {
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
  if (isPrivateHost(url.hostname)) throw new Error("Base URL 不能使用本机、内网、链路本地或云元数据地址");
  return url;
}

export function normalizeBaseURL(type: ProviderType, input: string, apiStyle: ApiStyle = defaultApiStyle(type)): string {
  if (!isProviderType(type)) throw new Error("提供商类型无效");
  if (!isApiStyleFor(type, apiStyle)) throw new Error("接口与提供商类型不匹配");
  const url = parseProviderURL(input);
  let path = url.pathname.replace(/\/+$/, "");
  path = path.replace(LEGACY_ENDPOINT_SUFFIX, "").replace(/\/+$/, "");
  if (path === "") path = versionPath(type, apiStyle);
  for (const key of [...url.searchParams.keys()]) {
    const name = key.toLowerCase();
    if (name === "bate" || name === "beta") url.searchParams.delete(key);
  }
  return `${url.origin}${path}${url.search}`;
}

const LEGACY_REQUEST_QUERY_KEYS = new Set(["bate", "beta"]);

/** 从旧完整地址里取出仍需随请求发送的 bate / beta 参数。 */
export function legacyRequestQuery(input: string): string | null {
  try {
    const url = new URL(input.trim());
    const params = new URLSearchParams();
    for (const [key, value] of url.searchParams) {
      if (LEGACY_REQUEST_QUERY_KEYS.has(key.toLowerCase())) params.append(key, value);
    }
    const query = params.toString();
    return query || null;
  } catch {
    return null;
  }
}

/** 连接上的附加查询参数，不含开头的问号。空值表示不附加。 */
export function normalizeRequestQuery(input: string | null | undefined): string | null {
  const trimmed = (input ?? "").trim().replace(/^\?+/, "");
  if (!trimmed) return null;
  const params = new URLSearchParams(trimmed);
  if ([...params.keys()].some((key) => !key.trim())) throw new Error("附加查询参数格式无效");
  const query = params.toString();
  if (!query) throw new Error("附加查询参数格式无效");
  return query;
}

/** 把附加查询参数拼到已经规范化的 Base URL 上。 */
export function withRequestQuery(baseURL: string, requestQuery: string | null | undefined): string {
  const query = normalizeRequestQuery(requestQuery);
  if (!query) return baseURL;
  const url = new URL(baseURL);
  const extra = new URLSearchParams(query);
  for (const key of new Set(extra.keys())) {
    url.searchParams.delete(key);
    for (const value of extra.getAll(key)) url.searchParams.append(key, value);
  }
  return url.href;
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
  for (const row of rows) {
    const name = withoutModelSuffix(row.name, row.model);
    if (name) return name;
  }
  return "";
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
  DEFAULT_SITE_MAINTENANCE_MESSAGE,
  DEFAULT_SITE_TITLE,
  SITE_DESCRIPTION_MAX,
  SITE_FOOTER_LINKS_MAX,
  SITE_FOOTER_TEXT_MAX,
  SITE_IMAGE_MAX_BYTES,
  SITE_IMAGE_MIMES,
  SITE_LINK_TEXT_MAX,
  SITE_MAINTENANCE_MESSAGE_MAX,
  SITE_TITLE_MAX,
  SITE_URL_MAX,
  acceptSiteImage,
  isSiteImageMime,
  parseFooterLinks,
  parsePublicHttpUrl,
  parseSiteDescription,
  parseSiteFooterText,
  parseSiteMaintenanceMessage,
  parseSiteTitle,
  siteMaintenanceMessage,
  parseThemeColor,
  readFooterLinks,
  siteImageTypesMatch,
  sniffSiteImage,
  themeForeground,
} from "./site.ts";
export type { SiteFooterLink, SiteImageMime } from "./site.ts";
export { claudeProbeTemplates, templatesFromCatalog } from "./catalog-import.ts";
export type { CatalogTemplate } from "./catalog-import.ts";
export { templateBundle, templatesFromBundle } from "./template-bundle.ts";
export type { TemplateBundleItem } from "./template-bundle.ts";
export {
  DEFAULT_VISIT_LIMITS,
  VISIT_OFFSET_MINUTES,
  VISIT_PERIODS,
  VISIT_RANK_LIMIT,
  VISIT_TIMEZONE,
  addISODays,
  chartVisitDays,
  fillVisitDays,
  isPublicVisitPath,
  parseVisitPeriod,
  readUmamiError,
  readUmamiMetrics,
  readUmamiPageviews,
  readUmamiStats,
  umamiRange,
  visitPeriodDays,
  zonedISODate,
} from "./visits.ts";
export type { VisitDay, VisitPeriod, VisitQueryLimits, VisitRank, VisitSlice } from "./visits.ts";
export {
  DEFAULT_UMAMI_URL,
  normalizeAnalyticsConfig,
  umamiConfigured,
  umamiRecorderReady,
  umamiTrackerReady,
} from "./analytics-sites.ts";
export type { AnalyticsConfig } from "./analytics-sites.ts";
