/** 探活输出上限。Claude thinking 预算最低 1024，再低会把答案挤掉。 */
export const PROBE_MAX_OUTPUT_TOKENS = 1024;
/** Codex Responses 正文。模板 input 是对话之前的前缀，探活只在后面追加用户消息。 */
export function requestBody(
  sdkBody: Record<string, unknown>,
  metadata: Record<string, unknown> | null,
  pathname: string,
): Record<string, unknown> {
  return capProbeOutput(mergeRequestBody(sdkBody, metadata, pathname), pathname);
}
function mergeRequestBody(
  sdkBody: Record<string, unknown>,
  metadata: Record<string, unknown> | null,
  pathname: string,
): Record<string, unknown> {
  if (!metadata) return sdkBody;
  if (pathname.endsWith("/responses")) {
    const codex = codexRequestBody(sdkBody, metadata);
    if (codex) return codex;
  }
  if (pathname.endsWith("/chat/completions")) {
    const chat = Object.fromEntries(Object.entries(metadata).filter(([key]) => !RESPONSES_ONLY.has(key)));
    return { ...sdkBody, ...chat };
  }
  return { ...sdkBody, ...metadata };
}
function capProbeOutput(body: Record<string, unknown>, pathname: string): Record<string, unknown> {
  const next = { ...body };
  if (pathname.endsWith("/responses")) next.max_output_tokens = PROBE_MAX_OUTPUT_TOKENS;
  else next.max_tokens = PROBE_MAX_OUTPUT_TOKENS;
  if ("max_completion_tokens" in next) next.max_completion_tokens = PROBE_MAX_OUTPUT_TOKENS;
  if ("max_output_tokens" in body && !pathname.endsWith("/responses")) next.max_output_tokens = PROBE_MAX_OUTPUT_TOKENS;
  if (isRecord(next.generationConfig)) next.generationConfig = { ...next.generationConfig, maxOutputTokens: PROBE_MAX_OUTPUT_TOKENS };
  return next;
}
const RESPONSES_ONLY = new Set([
  "input",
  "client_metadata",
  "instructions",
  "include",
  "prompt_cache_key",
  "text",
  "store",
  "parallel_tool_calls",
  "tool_choice",
  "tools",
  "output_config",
  "thinking",
  "system",
  "max_tokens",
]);
function codexRequestBody(sdkBody: Record<string, unknown>, metadata: Record<string, unknown>): Record<string, unknown> | null {
  if (!Array.isArray(metadata.input) || !isRecord(metadata.client_metadata)) return null;
  const input = [...metadata.input];
  const challenge = challengeText(sdkBody);
  if (challenge) {
    input.push({ type: "message", role: "user", content: [{ type: "input_text", text: challenge }] });
  }
  const body: Record<string, unknown> = {};
  if (typeof sdkBody.model === "string") body.model = sdkBody.model;
  body.stream = metadata.stream ?? true;
  body.input = input;
  if (metadata.tools !== undefined) body.tools = metadata.tools;
  if (metadata.tool_choice !== undefined) body.tool_choice = metadata.tool_choice;
  if (metadata.parallel_tool_calls !== undefined) body.parallel_tool_calls = metadata.parallel_tool_calls;
  if (metadata.reasoning !== undefined) body.reasoning = metadata.reasoning;
  if (metadata.store !== undefined) body.store = metadata.store;
  if (metadata.include !== undefined) body.include = metadata.include;
  if (typeof metadata.instructions === "string" && metadata.instructions !== "") body.instructions = metadata.instructions;
  if (metadata.service_tier !== undefined) body.service_tier = metadata.service_tier;
  if (metadata.prompt_cache_key !== undefined) body.prompt_cache_key = metadata.prompt_cache_key;
  if (metadata.text !== undefined) body.text = metadata.text;
  body.client_metadata = metadata.client_metadata;
  return body;
}
function challengeText(body: Record<string, unknown>): string {
  if (typeof body.prompt === "string" && body.prompt.trim()) return body.prompt;
  for (const source of [body.input, body.messages]) {
    if (!Array.isArray(source)) continue;
    for (let index = source.length - 1; index >= 0; index -= 1) {
      const item = source[index];
      if (!isRecord(item) || (item.role !== undefined && item.role !== "user")) continue;
      const text = textOf(item.content ?? item).trim();
      if (text) return text;
    }
  }
  return "";
}
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join("");
  if (!isRecord(value)) return "";
  if (typeof value.text === "string") return value.text;
  if (value.content !== undefined) return textOf(value.content);
  return "";
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
