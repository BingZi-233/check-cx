import { claudePrefix } from "./claude-prefix.ts";
import { codexPrefix } from "./codex-prefix.ts";

export interface CatalogTemplate {
  name: string;
  model: string;
  type: "openai" | "anthropic";
  requestHeader: Record<string, string>;
  metadata: Record<string, unknown>;
}

const VERBOSITY = new Set(["low", "medium", "high"]);

interface CodexContent {
  type: string;
  text: string;
}

interface CodexMessage {
  baseInstructions: boolean;
  passthrough: Record<string, unknown>;
  content: CodexContent[];
}

function recordOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isCatalogModel(item: Record<string, unknown>): boolean {
  return typeof item.slug === "string"
    && item.slug.trim().length > 0
    && (typeof item.use_responses_lite === "boolean" || Array.isArray(item.supported_reasoning_levels));
}

function probeUuid(seed: string): string {
  let state = 2166136261;
  const bytes: number[] = [];
  for (let index = 0; index < 16; index += 1) {
    state ^= seed.charCodeAt(index % seed.length);
    state = Math.imul(state, 16777619);
    bytes.push(state & 0xff);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function clientVersion(root: Record<string, unknown>): string {
  if (typeof root.client_version !== "string") return "";
  const version = root.client_version.trim();
  if (!/^[\w.+-]{1,32}$/.test(version)) return "";
  return version;
}

/** Codex 把目录里的 ultra 发成 max。none 表示这次请求不带推理档位。 */
function reasoningEffort(record: Record<string, unknown>): string {
  if (typeof record.default_reasoning_level !== "string") return "";
  const effort = record.default_reasoning_level.trim().toLowerCase();
  if (!effort || effort === "none") return "";
  if (effort === "ultra") return "max";
  return effort;
}

function reasoningSummary(record: Record<string, unknown>): string {
  if (typeof record.default_reasoning_summary !== "string") return "";
  const summary = record.default_reasoning_summary.trim().toLowerCase();
  if (!summary || summary === "none") return "";
  return summary;
}

function usesCodeMode(record: Record<string, unknown>): boolean {
  const mode = typeof record.tool_mode === "string" ? record.tool_mode.trim().toLowerCase() : "";
  if (mode === "code_mode" || mode === "code_mode_only") return true;
  return record.shell_type === "unified_exec";
}

function isBaseInstructions(message: Record<string, unknown>): boolean {
  const passthrough = message.internal_chat_message_metadata_passthrough;
  if (!passthrough || typeof passthrough !== "object" || Array.isArray(passthrough)) return false;
  const kinds = (passthrough as { content_item_kinds?: unknown }).content_item_kinds;
  return Array.isArray(kinds) && kinds.includes("model.base_instructions");
}

function messageText(message: Record<string, unknown>): string {
  if (!Array.isArray(message.content)) return "";
  return message.content.map((part) => {
    if (!part || typeof part !== "object" || Array.isArray(part)) return "";
    const text = (part as { text?: unknown }).text;
    return typeof text === "string" ? text : "";
  }).join("");
}

function instructionsText(record: Record<string, unknown>): string {
  const messages = recordOf(record.model_messages);
  if (!messages || typeof messages.instructions_template !== "string") return "";
  return messages.instructions_template;
}

/** 目录里的模型说明替换抓到的那一份。技能、权限和协作消息保持 Codex 原文。 */
function developerMessages(record: Record<string, unknown>, turnId: string): Record<string, unknown>[] {
  const instructions = instructionsText(record);
  const result: Record<string, unknown>[] = [];
  for (const message of codexPrefix.messages as CodexMessage[]) {
    const content = message.baseInstructions && instructions
      ? [{ type: "input_text", text: instructions }]
      : message.content;
    result.push({
      type: "message",
      role: "developer",
      content,
      internal_chat_message_metadata_passthrough: { ...message.passthrough, turn_id: turnId },
    });
  }
  return result;
}

function verbosity(record: Record<string, unknown>): string {
  if (record.support_verbosity !== true || typeof record.default_verbosity !== "string") return "";
  const value = record.default_verbosity.trim().toLowerCase();
  return VERBOSITY.has(value) ? value : "";
}

function codexTemplate(
  model: string,
  name: string,
  record: Record<string, unknown>,
  version: string,
): CatalogTemplate {
  const lite = record.use_responses_lite === true;
  const effort = reasoningEffort(record);
  const summary = reasoningSummary(record);
  const installationId = probeUuid("check-cx:codex:installation");
  const sessionId = probeUuid(`${model}:session`);
  const threadId = probeUuid(`${model}:thread`);
  const turnId = probeUuid(`${model}:turn`);
  const windowId = probeUuid(`${model}:window`);
  const turnMetadata = JSON.stringify({
    installation_id: installationId,
    session_id: sessionId,
    thread_id: threadId,
    turn_id: turnId,
    window_id: windowId,
    request_kind: "turn",
  });
  const requestHeader: Record<string, string> = {
    originator: "codex_cli_rs",
    "User-Agent": version ? `codex_cli_rs/${version}` : "codex_cli_rs",
    "session-id": sessionId,
    "thread-id": threadId,
    "x-client-request-id": threadId,
    "x-codex-window-id": windowId,
    "x-codex-turn-metadata": turnMetadata,
  };
  if (lite) requestHeader["x-openai-internal-codex-responses-lite"] = "true";
  const reasoning: Record<string, string> = {};
  if (effort) reasoning.effort = effort;
  if (summary) reasoning.summary = summary;
  if (lite && (effort || summary)) reasoning.context = "all_turns";
  const level = verbosity(record);
  const codex = usesCodeMode(record);
  const messages = codex ? developerMessages(record, turnId) : [];
  const base = messages.find(isBaseInstructions);
  const baseText = base ? messageText(base) : "";
  const inputMessages = lite ? messages : messages.filter((message) => !isBaseInstructions(message));
  const metadata: Record<string, unknown> = {
    model,
    stream: true,
    store: false,
    input: codex
      ? [{ type: "additional_tools", role: "developer", tools: codexPrefix.tools }, ...inputMessages]
      : [],
    tool_choice: "auto",
    parallel_tool_calls: !lite && record.supports_parallel_tool_calls === true,
    include: effort || summary ? ["reasoning.encrypted_content"] : [],
    prompt_cache_key: sessionId,
    client_metadata: {
      "x-codex-installation-id": installationId,
      session_id: sessionId,
      thread_id: threadId,
      turn_id: turnId,
      "x-codex-window-id": windowId,
      "x-codex-turn-metadata": turnMetadata,
    },
  };
  if (!lite && codex) {
    metadata.tools = codexPrefix.tools;
    if (baseText) metadata.instructions = baseText;
  }
  if (Object.keys(reasoning).length > 0) metadata.reasoning = reasoning;
  if (level) metadata.text = { verbosity: level };
  return { name, model, type: "openai", requestHeader, metadata };
}

const CLAUDE_MODELS = ["claude-opus-5-5", "claude-opus-5-6", "claude-sonnet-5-5", "claude-sonnet-5-6"];

function isFable(model: string): boolean {
  return model.toLowerCase().includes("fable");
}

/** Claude Code 的系统提示和工具。探活只追加用户消息。名称里带 fable 的模型不写。 */
export function claudeProbeTemplates(models: readonly string[] = CLAUDE_MODELS): CatalogTemplate[] {
  const seen = new Set<string>();
  const result: CatalogTemplate[] = [];
  for (const item of models) {
    const model = item.trim().toLowerCase();
    if (!model || isFable(model) || seen.has(model)) continue;
    seen.add(model);
    result.push({
      name: model,
      model,
      type: "anthropic",
      requestHeader: {
        "User-Agent": `claude-cli/${claudePrefix.version} (external, cli)`,
        accept: "application/json",
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "claude-code-20250219,interleaved-thinking-2025-05-14,effort-2025-11-24",
        "anthropic-client-version": claudePrefix.version,
        "anthropic-client-platform": "linux",
        "anthropic-client-os": "Linux",
        "anthropic-dangerous-direct-browser-access": "true",
        "x-app": "cli",
        "x-stainless-lang": "js",
        "x-stainless-runtime": "bun",
        "x-stainless-arch": "x64",
        "x-stainless-os": "Linux",
        "x-stainless-retry-count": "0",
      },
      metadata: {
        model,
        stream: true,
        max_tokens: 128000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: claudePrefix.system.map((block) => ({ ...block, cache_control: { type: "ephemeral" } })),
        tools: claudePrefix.tools.filter((tool) => !tool.name.startsWith("mcp__")),
      },
    });
  }
  return result;
}

/** 从 Codex 导出的模型目录取出可调用模型，并写成 Codex Responses 探活请求。 */
export function templatesFromCatalog(payload: unknown): CatalogTemplate[] {
  const root = recordOf(payload);
  if (!root || !Array.isArray(root.models)) throw new Error("模型目录格式无效");
  const version = clientVersion(root);
  const seen = new Set<string>();
  const result: CatalogTemplate[] = [];
  let recognized = 0;
  for (const item of root.models) {
    const record = recordOf(item);
    if (!record || !isCatalogModel(record)) continue;
    recognized += 1;
    if (record.supported_in_api === false || record.visibility === "hide") continue;
    const model = (record.slug as string).trim().toLowerCase();
    if (seen.has(model)) continue;
    seen.add(model);
    const display = typeof record.display_name === "string" ? record.display_name.trim() : "";
    result.push(codexTemplate(model, (display || model).toLowerCase(), record, version));
  }
  if (recognized === 0) throw new Error("模型目录格式无效");
  return result;
}
