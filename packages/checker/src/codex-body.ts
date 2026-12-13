/** Codex Responses 正文。模板 metadata 带上 input 和 client_metadata 时，检查请求改用这套字段。 */
export function requestBody(
  sdkBody: Record<string, unknown>,
  metadata: Record<string, unknown> | null,
  pathname: string,
): Record<string, unknown> {
  if (!metadata) return sdkBody;
  if (pathname.endsWith("/responses")) {
    const codex = codexRequestBody(sdkBody, metadata);
    if (codex) return codex;
  }
  return { ...sdkBody, ...metadata };
}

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
  if (metadata.prompt_cache_key !== undefined) body.prompt_cache_key = metadata.prompt_cache_key;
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
