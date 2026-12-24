import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { streamText } from "ai";
import pLimit from "p-limit";
import {
  DEGRADED_THRESHOLD_MS,
  HEALTH_CHECK_TIMEOUT_MS,
  canonicalApiStyle,
  parseProviderURL,
  withRequestQuery,
  type HealthStatus,
  type ResolvedCheckTarget,
} from "@check-cx/domain";
import { generateChallenge, validateResponse } from "./challenge.ts";
import { requestBody } from "./codex-body.ts";
import { measureEndpointPing } from "./ping.ts";
import { providerFetch } from "./provider-fetch.ts";
import { parseReasoningSuffix, type ReasoningEffort } from "./reasoning.ts";
import { redactSecret, sanitize } from "./sanitize.ts";

const EXCLUDED_METADATA_KEYS = new Set(["model", "prompt", "messages", "abortSignal"]);
// 未知模型不在 SDK 目录里时，省略此项会打兼容模式警告，并被收成 4096。
const MAX_OUTPUT_TOKENS = 4096;
const REASONING_PATTERNS = [/codex/i, /\bgpt-5/i, /\bo[1-9](?:-|$)/i, /\bdeepseek-r1/i, /\bqwq/i];
const ABORTED = /request was aborted\.?/i;

export interface CheckOutcome {
  id: string;
  name: string;
  type: ResolvedCheckTarget["type"];
  model: string;
  endpoint: string;
  groupName: string | null;
  subgroup: string | null;
  status: HealthStatus;
  latencyMs: number | null;
  pingLatencyMs: number | null;
  checkedAt: string;
  message: string;
  challenge: {
    category: string;
    expectedAnswer: string;
    responseExcerpt: string | null;
    passed: boolean;
  } | null;
}

function parseModel(model: string): { modelId: string; reasoningEffort?: ReasoningEffort } {
  const trimmed = model.trim();
  const suffixed = parseReasoningSuffix(trimmed);
  if (suffixed) return suffixed;
  if (REASONING_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return { modelId: trimmed, reasoningEffort: "medium" };
  }
  return { modelId: trimmed };
}

function stripThink(text: string): { content: string; think: string } {
  let think = "";
  let content = text;
  const capture = (_match: string, inner: string) => {
    think += inner;
    return "";
  };
  for (const tag of ["think", "thinking", "thought", "reasoning"]) {
    content = content.replace(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "gi"), capture);
    content = content.replace(new RegExp(`^([\\s\\S]*?)</${tag}>`, "i"), capture);
    content = content.replace(new RegExp(`<${tag}>([\\s\\S]*)$`, "i"), capture);
  }
  return { content: content.trim(), think: think.trim() };
}

function customFetch(endpoint: string, metadata: Record<string, unknown> | null, headers: Record<string, string>) {
  return async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const requestUrl = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const endpointUrl = new URL(endpoint);
    for (const key of new Set(endpointUrl.searchParams.keys())) {
      requestUrl.searchParams.delete(key);
      for (const value of endpointUrl.searchParams.getAll(key)) requestUrl.searchParams.append(key, value);
    }
    const merged = new Headers(init?.headers);
    for (const [key, value] of Object.entries(headers)) merged.set(key, value);
    const nextInput = input instanceof Request ? new Request(requestUrl, input) : requestUrl;
    const options: RequestInit = { ...init, headers: merged, redirect: "error" };
    if (init?.method?.toUpperCase() === "POST" && typeof init.body === "string") {
      try {
        const body = JSON.parse(init.body) as Record<string, unknown>;
        options.body = JSON.stringify(requestBody(body, metadata, requestUrl.pathname));
      } catch {
        // 非 JSON 请求保留原始 body。
      }
    }
    return providerFetch(nextInput, options);
  };
}

function providerBaseURL(endpoint: string): string {
  const url = new URL(endpoint.trim());
  url.search = "";
  url.hash = "";
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

function createModel(target: ResolvedCheckTarget) {
  const endpoint = withRequestQuery(target.endpoint.trim(), target.requestQuery);
  const { modelId, reasoningEffort } = parseModel(target.model);
  const metadata = target.metadata
    ? Object.fromEntries(Object.entries(target.metadata).filter(([key]) => !EXCLUDED_METADATA_KEYS.has(key)))
    : null;
  const fetchImpl = customFetch(endpoint, metadata && Object.keys(metadata).length > 0 ? metadata : null, {
    "User-Agent": "check-cx/0.1.0",
    ...(target.requestHeaders ?? {}),
  });
  const baseURL = providerBaseURL(endpoint);
  if (target.type === "openai") {
    const provider = createOpenAI({ apiKey: target.apiKey, baseURL, fetch: fetchImpl });
    // 旧库里的 responses 会先收成 openai-responses，再走 Responses API。
    const style = canonicalApiStyle("openai", target.apiStyle);
    const model = style === "openai-responses" ? provider.responses(modelId) : provider.chat(modelId);
    return { model, reasoningEffort };
  }
  if (target.type === "anthropic") {
    const provider = createAnthropic({ apiKey: target.apiKey, baseURL, fetch: fetchImpl });
    return { model: provider(modelId), reasoningEffort: undefined };
  }
  if (target.type === "gemini" && target.apiStyle === "native") {
    const provider = createGoogle({ apiKey: target.apiKey, baseURL, fetch: fetchImpl });
    return { model: provider(modelId), reasoningEffort: undefined };
  }
  const provider = createOpenAICompatible({
    name: "gemini",
    apiKey: target.apiKey,
    baseURL,
    fetch: fetchImpl,
  });
  return { model: provider(modelId), reasoningEffort: undefined };
}

function outcome(
  target: ResolvedCheckTarget,
  status: HealthStatus,
  latencyMs: number | null,
  pingLatencyMs: number | null,
  checkedAt: string,
  message: string,
  challenge: CheckOutcome["challenge"],
): CheckOutcome {
  return {
    id: target.id,
    name: target.name,
    type: target.type,
    model: target.model,
    endpoint: target.endpoint,
    groupName: target.groupName,
    subgroup: target.subgroup,
    status,
    latencyMs,
    pingLatencyMs,
    checkedAt,
    message: sanitize(message, target.apiKey),
    challenge,
  };
}

async function checkOnce(target: ResolvedCheckTarget): Promise<CheckOutcome> {
  const startedAt = Date.now();
  const checkedAt = new Date(startedAt).toISOString();
  let pingPromise: Promise<number | null> | null = null;
  try {
    // 旧连接也要在发起 ping 和模型请求之前校验。
    parseProviderURL(target.endpoint);
    // ping 与模型请求并行，立即接住地址校验异常，避免等待流结束期间出现未处理的拒绝。
    let pingError: unknown;
    pingPromise = measureEndpointPing(target.endpoint).catch((error: unknown) => {
      pingError = error;
      return null;
    });
    const challenge = generateChallenge();
    const created = createModel(target);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);
    let streamError: unknown = null;
    const result = streamText({
      model: created.model,
      prompt: challenge.prompt,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal: controller.signal,
      ...(created.reasoningEffort ? { providerOptions: { openai: { reasoningEffort: created.reasoningEffort } } } : {}),
      onError: ({ error }) => {
        streamError = error;
      },
    });
    let text = "";
    let reasoning = "";
    let firstTokenAt: number | null = null;
    try {
      for await (const part of result.fullStream) {
        const delta = "text" in part && typeof part.text === "string" ? part.text : "";
        if (part.type === "text-delta") text += delta;
        if (part.type === "reasoning-delta") reasoning += delta;
        if (firstTokenAt === null && delta.trim()) firstTokenAt = Date.now();
      }
    } finally {
      clearTimeout(timeout);
    }
    const pingLatencyMs = await pingPromise;
    if (pingError) throw pingError;
    const latencyMs = firstTokenAt === null ? Date.now() - startedAt : firstTokenAt - startedAt;
    if (streamError) {
      return outcome(target, "error", latencyMs, pingLatencyMs, checkedAt, errorMessage(streamError), null);
    }
    if (!text.trim() && !reasoning.trim()) {
      return outcome(target, "failed", latencyMs, pingLatencyMs, checkedAt, "回复为空", null);
    }
    const stripped = stripThink(text);
    const response = stripped.content || stripped.think || reasoning;
    const validation = validateResponse(redactSecret(response, target.apiKey), challenge.expectedAnswer);
    const challengeResult = {
      category: challenge.category,
      expectedAnswer: challenge.expectedAnswer,
      responseExcerpt: validation.normalized,
      passed: validation.valid,
    };
    if (!validation.valid) {
      return outcome(
        target,
        "validation_failed",
        latencyMs,
        pingLatencyMs,
        checkedAt,
        `回复验证失败: 期望 "${challenge.expectedAnswer}", 实际: "${validation.normalized || "(空)"}"`,
        challengeResult,
      );
    }
    const status: HealthStatus = latencyMs <= DEGRADED_THRESHOLD_MS ? "operational" : "degraded";
    const message = status === "degraded" ? `响应成功但耗时 ${latencyMs}ms` : `验证通过 (${latencyMs}ms)`;
    return outcome(target, status, latencyMs, pingLatencyMs, checkedAt, message, challengeResult);
  } catch (error) {
    return outcome(target, "error", null, await pingPromise, checkedAt, errorMessage(error), null);
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "检查失败";
}

export async function runCheck(target: ResolvedCheckTarget): Promise<CheckOutcome> {
  let last = await checkOnce(target);
  for (let attempt = 0; attempt < 2 && last.status === "failed" && ABORTED.test(last.message); attempt += 1) {
    last = await checkOnce(target);
  }
  return last;
}

export async function runChecks(targets: ResolvedCheckTarget[], concurrency: number): Promise<CheckOutcome[]> {
  const limit = pLimit(concurrency);
  const results = await Promise.all(targets.map((target) => limit(() => runCheck(target))));
  return results.sort((left, right) => left.name.localeCompare(right.name));
}
