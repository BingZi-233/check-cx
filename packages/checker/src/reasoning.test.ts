import assert from "node:assert/strict";
import test from "node:test";
import { parseReasoningSuffix, reasoningSuffix } from "./reasoning.ts";

test("reasoning suffix keeps codex efforts and strips them from the model id", () => {
  assert.equal(reasoningSuffix("low"), "low");
  assert.equal(reasoningSuffix(" MINI "), "low");
  assert.equal(reasoningSuffix("ultra"), "ultra");
  assert.equal(reasoningSuffix("none"), null);
  assert.equal(reasoningSuffix(null), null);
  assert.deepEqual(parseReasoningSuffix("gpt-6.2-sol@low"), { modelId: "gpt-6.2-sol", reasoningEffort: "low" });
  assert.deepEqual(parseReasoningSuffix("gpt-6-sol#medium"), { modelId: "gpt-6-sol", reasoningEffort: "medium" });
  assert.deepEqual(parseReasoningSuffix("gpt-6.3-astra@none"), { modelId: "gpt-6.3-astra" });
  assert.equal(parseReasoningSuffix("gpt-4.1"), null);
});
