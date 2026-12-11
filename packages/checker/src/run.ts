import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { streamText } from "ai";
import pLimit from "p-limit";
import {
  DEGRADED_THRESHOLD_MS,
  HEALTH_CHECK_TIMEOUT_MS,
  type HealthStatus,
  type ResolvedCheckTarget,
} from "@check-cx/domain";
import { generateChallenge, validateResponse } from "./challenge.ts";
import { measureEndpointPing } from "./ping.ts";

const EXCLUDED_METADATA_KEYS = new Set(["model", "prompt", "messages", "abortSignal"]);
const API_PATH_SUFFIX = /\/(chat\/completions|responses|messages)\/?$/;
const GOOGLE_ENDPOINT = /\/v\d+\w*\/models\/[^/:]+:(generateContent|streamGenerateContent)\/?$/;
const REASONING_ALIASES: Record<string, "low" | "medium" | "high"> = {
  mini: "low",
  minimal: "low",
  low: "low",
  medium: "medium",
  high: "high",
};
const REASONING_PATTERNS = [/codex/i, /\bgpt-5/i, /\bo[1-9](?:-|$)/i, /\bdeepseek-r1/i, /\bqwq/i];
const ABORTED = /request was aborted\.?/i;

export interface CheckOutcome {
  id: string;
  name: string;
  type: ResolvedCheckTarget["type"];
  model: string;
  endpoint: string;
  groupName: string | null;
  status: HealthStatus;
  latencyMs: number | null;
  pingLatencyMs: number | null;
  checkedAt: string;
  message: string;
  challenge: {
    difficulty: number;
    category: string;
    expectedAnswer: string;
    responseExcerpt: string | null;
    passed: boolean;
  } | null;
}

function deriveBaseURL(endpoint: string): string {
  const [path] = endpoint.split("?");
  return path.replace(API_PATH_SUFFIX, "");
}

function parseModel(model: string): { modelId: string; reasoningEffort?: "low" | "medium" | "high" } {
  const trimmed = model.trim();
  const match = trimmed.match(/^(.*?)[@#](mini|minimal|low|medium|high)$/i);
  if (match) {
    return { modelId: match[1].trim() || trimmed, reasoningEffort: REASONING_ALIASES[match[2].toLowerCase()] };
  }
  if (REASONING_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return { modelId: trimmed, reasoningEffort: "medium" };
  }
  return { modelId: trimmed };
}

function sanitize(message: string): string {
  return message.replace(/sk-[a-z0-9_-]+/gi, "sk-***").replace(/bearer\s+\S+/gi, "bearer ***").slice(0, 500);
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
    if (init?.method?.toUpperCase() !== "POST" || typeof init.body !== "string") {
      return fetch(nextInput, { ...init, headers: merged });
    }
    try {
      const body = JSON.parse(init.body) as Record<string, unknown>;
      return fetch(nextInput, {
        ...init,
        headers: merged,
        body: JSON.stringify(metadata ? { ...body, ...metadata } : body),
      });
    } catch {
      return fetch(nextInput, { ...init, headers: merged });
    }
  };
}

function createModel(target: ResolvedCheckTarget) {
  const endpoint = target.endpoint.trim();
  const { modelId, reasoningEffort } = parseModel(target.model);
  const metadata = target.metadata
    ? Object.fromEntries(Object.entries(target.metadata).filter(([key]) => !EXCLUDED_METADATA_KEYS.has(key)))
    : null;
  const fetchImpl = customFetch(endpoint, metadata && Object.keys(metadata).length > 0 ? metadata : null, {
    "User-Agent": "check-cx/0.1.0",
    ...(target.requestHeaders ?? {}),
  });
  if (target.type === "openai") {
    const provider = createOpenAI({ apiKey: target.apiKey, baseURL: deriveBaseURL(endpoint), fetch: fetchImpl });
    const responses = /\/responses\/?$/.test(endpoint.split("?")[0]);
    return { model: responses ? provider.responses(modelId) : provider.chat(modelId), reasoningEffort: responses ? reasoningEffort : reasoningEffort };
  }
  if (target.type === "anthropic") {
    const provider = createAnthropic({ apiKey: target.apiKey, baseURL: deriveBaseURL(endpoint), fetch: fetchImpl });
    return { model: provider(modelId), reasoningEffort: undefined };
  }
  if (GOOGLE_ENDPOINT.test(endpoint)) {
    const base = endpoint.match(/^(https:\/\/generativelanguage\.googleapis\.com\/v\d+\w*)/)?.[1] ?? endpoint;
    const provider = createGoogle({ apiKey: target.apiKey, baseURL: base, fetch: fetchImpl });
    return { model: provider(modelId), reasoningEffort: undefined };
  }
  const provider = createOpenAICompatible({
    name: "gemini",
    apiKey: target.apiKey,
    baseURL: deriveBaseURL(endpoint),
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
    status,
    latencyMs,
    pingLatencyMs,
    checkedAt,
    message: sanitize(message),
    challenge,
  };
}

async function checkOnce(target: ResolvedCheckTarget): Promise<CheckOutcome> {
  const startedAt = Date.now();
  const checkedAt = new Date(startedAt).toISOString();
  const pingPromise = measureEndpointPing(target.endpoint);
  const challenge = generateChallenge();
  try {
    const created = createModel(target);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);
    let streamError: unknown = null;
    const result = streamText({
      model: created.model,
      prompt: challenge.prompt,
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
    const latencyMs = firstTokenAt === null ? Date.now() - startedAt : firstTokenAt - startedAt;
    if (streamError) {
      return outcome(target, "error", latencyMs, pingLatencyMs, checkedAt, errorMessage(streamError), null);
    }
    if (!text.trim() && !reasoning.trim()) {
      return outcome(target, "failed", latencyMs, pingLatencyMs, checkedAt, "回复为空", null);
    }
    const stripped = stripThink(text);
    const response = stripped.content || stripped.think || reasoning;
    const validation = validateResponse(response, challenge.expectedAnswer);
    const challengeResult = {
      difficulty: challenge.difficulty,
      category: challenge.category,
      expectedAnswer: challenge.expectedAnswer,
      responseExcerpt: validation.normalized,
      passed: validation.valid,
    };
    if (!validation.valid && challenge.difficulty <= 2) {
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
    const message =
      status === "degraded"
        ? `响应成功但耗时 ${latencyMs}ms`
        : validation.valid
          ? `验证通过 (${latencyMs}ms)`
          : `响应成功 (${latencyMs}ms)`;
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
