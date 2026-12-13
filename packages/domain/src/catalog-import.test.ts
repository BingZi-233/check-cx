import assert from "node:assert/strict";
import test from "node:test";
import { templatesFromCatalog } from "./catalog-import.ts";

const catalog = {
  models: [
    { slug: "gpt-6.2-sol", display_name: "GPT-6.2-Sol", visibility: "list", supported_in_api: true, use_responses_lite: true, default_reasoning_level: "Low", base_instructions: "ignore" },
    { slug: "codex-auto-review", display_name: "Codex Auto Review", visibility: "hide", supported_in_api: true, use_responses_lite: true, default_reasoning_level: "medium" },
    { slug: "internal", visibility: "list", supported_in_api: false, use_responses_lite: true, default_reasoning_level: "low" },
    { slug: "gpt-6.3-astra", display_name: "gpt-6.3-astra", visibility: "list", supported_in_api: true, use_responses_lite: false, default_reasoning_level: null, supported_reasoning_levels: [] },
  ],
};

test("catalog import keeps callable models and their reasoning effort", () => {
  assert.deepEqual(templatesFromCatalog(catalog), [
    { name: "GPT-6.2-Sol", model: "gpt-6.2-sol", metadata: { model: "gpt-6.2-sol", reasoning: { effort: "low" } } },
    { name: "gpt-6.3-astra", model: "gpt-6.3-astra", metadata: { model: "gpt-6.3-astra" } },
  ]);
});

test("catalog import rejects a normal model list", () => {
  assert.throws(() => templatesFromCatalog({ data: [{ id: "gpt-4.1" }] }), /模型目录格式无效/);
});
