export const DEFAULT_UMAMI_URL = "https://analyze.bingzi.online";

export interface AnalyticsConfig {
  url: string;
  websiteId: string;
  apiKey: string;
  trackerEnabled: boolean;
  recorderEnabled: boolean;
}

const LIMITS = {
  url: 300,
  websiteId: 64,
  apiKey: 500,
} as const;

const WEBSITE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeAnalyticsConfig(input: AnalyticsConfig, strict = true): AnalyticsConfig {
  return {
    url: normalizeUmamiUrl(input.url, strict),
    websiteId: normalizeWebsiteId(input.websiteId, strict),
    apiKey: bounded(input.apiKey, LIMITS.apiKey, "API 密钥"),
    trackerEnabled: Boolean(input.trackerEnabled),
    recorderEnabled: Boolean(input.recorderEnabled),
  };
}

export function umamiConfigured(config: AnalyticsConfig): boolean {
  return Boolean(config.url && config.websiteId && config.apiKey);
}

export function umamiTrackerReady(config: AnalyticsConfig): boolean {
  return Boolean(config.trackerEnabled && config.url && config.websiteId);
}

export function umamiRecorderReady(config: AnalyticsConfig): boolean {
  return umamiTrackerReady(config) && config.recorderEnabled;
}

function normalizeUmamiUrl(value: string, strict: boolean): string {
  const text = value.trim().replace(/\/+$/, "");
  if (!text) return DEFAULT_UMAMI_URL;
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Umami 地址无效");
    if (url.username || url.password) throw new Error("Umami 地址无效");
    const normalized = `${url.origin}${url.pathname}`.replace(/\/+$/, "");
    return bounded(normalized, LIMITS.url, "Umami 地址");
  } catch (error) {
    if (!strict && !(error instanceof Error && error.message === "Umami 地址过长")) return DEFAULT_UMAMI_URL;
    if (error instanceof Error && error.message.startsWith("Umami")) throw error;
    throw new Error("Umami 地址无效");
  }
}

function normalizeWebsiteId(value: string, strict: boolean): string {
  const text = value.trim().toLowerCase();
  if (!text) return "";
  if (!WEBSITE_ID.test(text)) {
    if (strict) throw new Error("网站 ID 无效");
    return "";
  }
  return text;
}

function bounded(value: string, max: number, label: string): string {
  const text = value.trim();
  if (text.length > max) throw new Error(`${label}过长`);
  return text;
}
