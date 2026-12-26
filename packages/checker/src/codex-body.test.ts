import assert from "node:assert/strict";
import test from "node:test";
import { PROBE_MAX_OUTPUT_TOKENS, requestBody } from "./codex-body.ts";
const metadata = {
  model: "gpt-6.2-sol",
  stream: true,
  input: [
    { type: "additional_tools", role: "developer", tools: [] },
    { type: "message", role: "developer", content: [{ type: "input_text", text: "instructions" }] },
  ],
  tool_choice: "auto",
  parallel_tool_calls: false,
  reasoning: { effort: "low", context: "all_turns" },
  store: false,
  include: ["reasoning.encrypted_content"],
  prompt_cache_key: "session-1",
  text: { verbosity: "low" },
  client_metadata: { session_id: "session-1" },
};
test("responses checks replace the SDK body with the Codex envelope", () => {
  const body = requestBody(
    {
      model: "gpt-6.2-sol",
      max_output_tokens: 4096,
      temperature: 0,
      input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "A: banana" }] }],
    },
    metadata,
    "/v1/responses",
  );
  assert.deepEqual(Object.keys(body), [
    "model",
    "stream",
    "input",
    "tool_choice",
    "parallel_tool_calls",
    "reasoning",
    "store",
    "include",
    "prompt_cache_key",
    "text",
    "client_metadata",
    "max_output_tokens",
  ]);
  assert.equal(body.max_output_tokens, PROBE_MAX_OUTPUT_TOKENS);
  assert.equal(body.temperature, undefined);
  const input = body.input as Array<Record<string, unknown>>;
  assert.equal(input.length, 3);
  assert.equal(input[2]?.role, "user");
  assert.equal((input[2]?.content as Array<{ text: string }>)[0]?.text, "A: banana");
  assert.deepEqual(body.text, { verbosity: "low" });
});
test("chat completions keep the probe message and drop the Responses envelope", () => {
  const body = requestBody(
    { model: "gpt-4.1", messages: [{ role: "user", content: "hi" }] },
    {
      input: [{ type: "message", role: "user" }],
      client_metadata: { session_id: "s" },
      tools: [],
      store: false,
      reasoning: { effort: "low" },
    },
    "/v1/chat/completions",
  );
  assert.deepEqual(body.messages, [{ role: "user", content: "hi" }]);
  assert.equal(body.input, undefined);
  assert.equal(body.client_metadata, undefined);
  assert.equal(body.tools, undefined);
  assert.deepEqual(body.reasoning, { effort: "low" });
});
test("anthropic messages keep the probe message and take Claude Code metadata", () => {
  const body = requestBody(
    { model: "claude-opus-5-5", messages: [{ role: "user", content: "A: banana" }], max_tokens: 4096, stream: true },
    {
      model: "claude-opus-5-5",
      stream: true,
      max_tokens: 128000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
      system: [{ type: "text", text: "You are Claude Code, Anthropic's official CLI for Claude." }],
      tools: [{ name: "Bash" }],
    },
    "/v1/messages",
  );
  assert.equal(body.model, "claude-opus-5-5");
  assert.deepEqual(body.messages, [{ role: "user", content: "A: banana" }]);
  assert.equal(body.max_tokens, PROBE_MAX_OUTPUT_TOKENS);
  assert.deepEqual(body.thinking, { type: "adaptive" });
  assert.equal((body.tools as Array<{ name: string }>)[0]?.name, "Bash");
});
test("other templates still merge onto the SDK body", () => {
  const body = requestBody(
    { model: "gpt-4.1", messages: [{ role: "user", content: "hi" }] },
    { reasoning: { effort: "low" } },
    "/v1/chat/completions",
  );
  assert.equal(body.model, "gpt-4.1");
  assert.deepEqual(body.reasoning, { effort: "low" });
  assert.deepEqual(body.messages, [{ role: "user", content: "hi" }]);
});
