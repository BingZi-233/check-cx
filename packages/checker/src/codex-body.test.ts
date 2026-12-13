import assert from "node:assert/strict";
import test from "node:test";
import { requestBody } from "./codex-body.ts";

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
    "client_metadata",
  ]);
  assert.equal(body.max_output_tokens, undefined);
  assert.equal(body.temperature, undefined);
  const input = body.input as Array<Record<string, unknown>>;
  assert.equal(input.length, 3);
  assert.equal(input[2]?.role, "user");
  assert.equal((input[2]?.content as Array<{ text: string }>)[0]?.text, "A: banana");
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
