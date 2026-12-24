import {
  isApiStyleFor,
  isProviderType,
  legacyRequestQuery,
  normalizeBaseURL,
  withRequestQuery,
  type ApiStyle,
  type ProviderType,
} from "@check-cx/domain";
import { providerFetch } from "./provider-fetch.ts";
import { sanitize } from "./sanitize.ts";

const PAGE_LIMIT = 20;
const TIMEOUT_MS = 15_000;

export async function listProviderModels(input: {
  type: ProviderType;
  apiStyle: ApiStyle;
  baseURL: string;
  requestQuery?: string | null;
  apiKey: string;
  requestHeaders?: Record<string, string> | null;
}): Promise<string[]> {
  if (!isProviderType(input.type)) throw new Error("提供商类型无效");
  if (!isApiStyleFor(input.type, input.apiStyle)) throw new Error("接口与提供商类型不匹配");
  const requestQuery = input.requestQuery === undefined ? legacyRequestQuery(input.baseURL) : input.requestQuery;
  const base = new URL(withRequestQuery(normalizeBaseURL(input.type, input.baseURL, input.apiStyle), requestQuery));
  const apiKey = input.apiKey.trim();
  if (!apiKey) throw new Error("缺少 API key");
  try {
    const ids = await collectWithFallback(input.type, input.apiStyle, base, apiKey, input.requestHeaders ?? null);
    return [...new Set(ids)].sort((left, right) => left.localeCompare(right));
  } catch (error) {
    if (error instanceof Error && (error.message === "拉取模型超时" || error.message === "模型列表格式无效" || error.message === "模型列表超过分页上限")) {
      throw error;
    }
    throw new Error(sanitize(error instanceof Error ? error.message : "拉取模型失败", apiKey));
  }
}

class NotFoundError extends Error {}

// 兼容网关常把模型列表放在别处（如 MiniMax：Base URL 为 /anthropic，列表在 /v1/models）。
// 按顺序尝试：Base URL 本身 → Base URL 补 /v1 → 域名根 /v1，仅在 404 时换下一个。
function listingBases(base: URL): URL[] {
  const path = base.pathname.replace(/\/+$/, "");
  const candidates = [path];
  if (!/\/v\d+\w*$/.test(path)) candidates.push(`${path}/v1`);
  candidates.push("/v1");
  return [...new Set(candidates)].map((candidate) => {
    const url = new URL(base.href);
    url.pathname = candidate || "/";
    return url;
  });
}

async function collectWithFallback(
  type: ProviderType,
  apiStyle: ApiStyle,
  base: URL,
  apiKey: string,
  extra: Record<string, string> | null,
): Promise<string[]> {
  const bases = listingBases(base);
  for (const [index, candidate] of bases.entries()) {
    try {
      return await collect(type, apiStyle, candidate, apiKey, extra);
    } catch (error) {
      if (!(error instanceof NotFoundError) || index === bases.length - 1) throw error;
    }
  }
  throw new Error("拉取模型失败");
}

function pageUrl(base: URL, params: Record<string, string>): string {
  const path = base.pathname.replace(/\/+$/, "");
  const url = new URL(`${base.origin}${path}/models`);
  for (const [key, value] of base.searchParams) url.searchParams.append(key, value);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.href;
}

function authHeaders(kind: "bearer" | "anthropic" | "google", apiKey: string, extra: Record<string, string> | null): Headers {
  const headers = new Headers();
  if (extra) {
    for (const [key, value] of Object.entries(extra)) headers.set(key, value);
  }
  headers.set("accept", "application/json");
  headers.set("user-agent", "check-cx/0.1.0");
  if (kind === "bearer") headers.set("authorization", `Bearer ${apiKey}`);
  if (kind === "anthropic") {
    headers.set("x-api-key", apiKey);
    // Anthropic 兼容网关（如 MiniMax）的 /models 只认 Authorization；官方接口同时带两者也接受。
    headers.set("authorization", `Bearer ${apiKey}`);
    headers.set("anthropic-version", "2023-06-01");
  }
  if (kind === "google") headers.set("x-goog-api-key", apiKey);
  return headers;
}

async function requestJson(url: string, headers: Headers, apiKey: string): Promise<unknown> {
  let response: Response;
  try {
    response = await providerFetch(url, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new Error("拉取模型超时");
    }
    throw new Error(sanitize(error instanceof Error ? error.message : "拉取模型失败", apiKey));
  }
  const body = await response.text();
  if (response.status === 404) throw new NotFoundError(sanitize(`拉取模型失败 (404) ${body}`, apiKey));
  if (!response.ok) throw new Error(sanitize(`拉取模型失败 (${response.status}) ${body}`, apiKey));
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Error("模型列表格式无效");
  }
}

function objectOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function stringIds(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("模型列表格式无效");
  const ids: string[] = [];
  for (const item of value) {
    const record = objectOf(item);
    if (record && typeof record.id === "string" && record.id.trim()) ids.push(record.id.trim());
  }
  return ids;
}

async function collect(
  type: ProviderType,
  apiStyle: ApiStyle,
  base: URL,
  apiKey: string,
  extra: Record<string, string> | null,
): Promise<string[]> {
  if (type === "anthropic") return collectAnthropic(base, apiKey, extra);
  if (type === "gemini" && apiStyle === "native") return collectGemini(base, apiKey, extra);
  const payload = objectOf(await requestJson(pageUrl(base, {}), authHeaders("bearer", apiKey, extra), apiKey));
  if (!payload) throw new Error("模型列表格式无效");
  return stringIds(payload.data);
}

async function collectAnthropic(base: URL, apiKey: string, extra: Record<string, string> | null): Promise<string[]> {
  const headers = authHeaders("anthropic", apiKey, extra);
  const ids: string[] = [];
  let after = "";
  for (let page = 0; page < PAGE_LIMIT; page += 1) {
    const params: Record<string, string> = {};
    if (after) params.after_id = after;
    const payload = objectOf(await requestJson(pageUrl(base, params), headers, apiKey));
    if (!payload) throw new Error("模型列表格式无效");
    ids.push(...stringIds(payload.data));
    if (payload.has_more !== true) return ids;
    if (typeof payload.last_id !== "string" || !payload.last_id || payload.last_id === after) {
      throw new Error("模型列表格式无效");
    }
    after = payload.last_id;
  }
  throw new Error("模型列表超过分页上限");
}

async function collectGemini(base: URL, apiKey: string, extra: Record<string, string> | null): Promise<string[]> {
  const headers = authHeaders("google", apiKey, extra);
  const ids: string[] = [];
  let pageToken = "";
  for (let page = 0; page < PAGE_LIMIT; page += 1) {
    const params: Record<string, string> = {};
    if (pageToken) params.pageToken = pageToken;
    const payload = objectOf(await requestJson(pageUrl(base, params), headers, apiKey));
    if (!payload) throw new Error("模型列表格式无效");
    if (!Array.isArray(payload.models)) throw new Error("模型列表格式无效");
    for (const item of payload.models) {
      const record = objectOf(item);
      if (!record || typeof record.name !== "string") continue;
      const methods = record.supportedGenerationMethods;
      if (!Array.isArray(methods) || !methods.includes("generateContent")) continue;
      const name = record.name.startsWith("models/") ? record.name.slice("models/".length) : record.name;
      if (name.trim()) ids.push(name.trim());
    }
    if (typeof payload.nextPageToken !== "string" || !payload.nextPageToken || payload.nextPageToken === pageToken) {
      return ids;
    }
    pageToken = payload.nextPageToken;
  }
  throw new Error("模型列表超过分页上限");
}
