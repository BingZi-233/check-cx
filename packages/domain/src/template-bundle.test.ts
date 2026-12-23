import assert from "node:assert/strict";
import test from "node:test";
import { templateBundle, templatesFromBundle } from "./template-bundle.ts";

const stored = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "GPT-6.2-Sol",
  type: "openai",
  requestHeader: { originator: "Claude Code", Accept: "text/event-stream" },
  metadata: {
    model: "gpt-6.2-sol",
    stream: true,
    input: [{ type: "message", role: "developer" }],
    client_metadata: { session_id: "11111111-1111-4111-8111-111111111111" },
    reasoning: { effort: "low", context: "all_turns" },
  },
};

test("template bundle round-trips a full template", () => {
  const bundle = templateBundle([stored, { name: "空", type: "anthropic", requestHeader: null, metadata: null }]);
  assert.deepEqual(Object.keys(bundle.templates[0] ?? {}), ["id", "name", "type", "requestHeader", "metadata", "models"]);
  assert.deepEqual(templatesFromBundle(bundle), [
    { ...stored, name: "gpt-6.2-sol", models: [] },
    { name: "空", type: "anthropic", requestHeader: null, metadata: null, models: [] },
  ]);
});

test("template bundle keeps model names and still reads files that omit them", () => {
  const bundle = templateBundle([{ ...stored, models: ["gpt-6.2-sol", " gpt-6.2-sol ", "other"] }]);
  assert.deepEqual(bundle.templates[0]?.models, ["gpt-6.2-sol", "other"]);
  assert.deepEqual(templatesFromBundle(bundle)[0]?.models, ["gpt-6.2-sol", "other"]);
  const legacy = templatesFromBundle({
    version: 1,
    templates: [{ name: "GPT", type: "openai", requestHeader: null, metadata: { model: "gpt" } }],
  });
  assert.equal(Object.hasOwn(legacy[0] ?? {}, "models"), false);
  assert.throws(
    () => templatesFromBundle({ version: 1, templates: [{ name: "A", type: "openai", requestHeader: null, metadata: null, models: [1] }] }),
    /模板包格式无效/,
  );
});

test("template bundle replaces metadata instead of merging it", () => {
  const parsed = templatesFromBundle({
    version: 1,
    templates: [{ name: "GPT", type: "openai", requestHeader: { A: "1" }, metadata: { model: "gpt" } }],
  });
  assert.deepEqual(parsed[0]?.metadata, { model: "gpt" });
  assert.deepEqual(parsed[0]?.requestHeader, { A: "1" });
});

test("template bundle keeps the same name on different provider types", () => {
  const parsed = templatesFromBundle({
    version: 1,
    templates: [
      { name: "同名", type: "openai", requestHeader: null, metadata: null },
      { name: "同名", type: "gemini", requestHeader: {}, metadata: { model: "gemini-flash" } },
    ],
  });
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0]?.id, undefined);
});

test("template bundle lowercases ids", () => {
  const parsed = templatesFromBundle({
    version: 1,
    templates: [{ id: "AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA", name: "A", type: "openai", requestHeader: null, metadata: null }],
  });
  assert.equal(parsed[0]?.id, "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
  assert.equal(parsed[0]?.name, "a");
});

test("template bundle rejects a catalog file, a bad shape, and duplicates", () => {
  assert.throws(() => templatesFromBundle({ models: [] }), /模板包格式无效/);
  assert.throws(() => templatesFromBundle({ version: 2, templates: [] }), /模板包格式无效/);
  assert.throws(() => templatesFromBundle({ version: 1, templates: [] }), /文件里没有模板/);
  assert.throws(
    () => templatesFromBundle({ version: 1, templates: [{ name: "A", type: "custom", requestHeader: null, metadata: null }] }),
    /模板包格式无效/,
  );
  assert.throws(
    () => templatesFromBundle({ version: 1, templates: [{ name: "A", type: "openai", requestHeader: { A: 1 }, metadata: null }] }),
    /模板包格式无效/,
  );
  assert.throws(
    () => templatesFromBundle({ version: 1, templates: [{ name: "A", type: "openai", requestHeader: null, metadata: [] }] }),
    /模板包格式无效/,
  );
  const duplicate = {
    version: 1,
    templates: [
      { id: stored.id, name: "A", type: "openai", requestHeader: null, metadata: { model: "gpt" } },
      { id: stored.id, name: "B", type: "openai", requestHeader: null, metadata: { model: "other" } },
    ],
  };
  assert.throws(() => templatesFromBundle(duplicate), /模板包里有重复的模板/);
  assert.throws(
    () =>
      templatesFromBundle({
        version: 1,
        templates: [
          { name: "A", type: "openai", requestHeader: null, metadata: { model: "gpt" } },
          { name: "B", type: "openai", requestHeader: null, metadata: { model: " gpt " } },
        ],
      }),
    /模板包里有重复的模板/,
  );
  assert.throws(
    () =>
      templatesFromBundle({
        version: 1,
        templates: [
          { name: "A", type: "openai", requestHeader: null, metadata: null },
          { name: "A", type: "openai", requestHeader: null, metadata: { note: "x" } },
        ],
      }),
    /模板包里有重复的模板/,
  );
});
