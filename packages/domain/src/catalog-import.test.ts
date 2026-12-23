import assert from "node:assert/strict";
import test from "node:test";
import { claudeProbeTemplates, templatesFromCatalog } from "./catalog-import.ts";

const catalog = {
  client_version: "0.172.0",
  models: [
    {
      slug: "gpt-6.2-sol",
      display_name: "GPT-6.2-Sol",
      visibility: "list",
      supported_in_api: true,
      use_responses_lite: true,
      tool_mode: "code_mode_only",
      shell_type: "unified_exec",
      default_reasoning_level: "Low",
      default_reasoning_summary: "none",
      support_verbosity: true,
      default_verbosity: "low",
      model_messages: { instructions_template: "PER-MODEL-INSTRUCTIONS" },
    },
    { slug: "codex-auto-review", display_name: "Codex Auto Review", visibility: "hide", supported_in_api: true, use_responses_lite: true, default_reasoning_level: "medium" },
    { slug: "internal", visibility: "list", supported_in_api: false, use_responses_lite: true, default_reasoning_level: "low" },
    {
      slug: "gpt-6.3-astra",
      display_name: "gpt-6.3-astra",
      visibility: "list",
      supported_in_api: true,
      use_responses_lite: false,
      default_reasoning_level: null,
      supported_reasoning_levels: [],
      supports_parallel_tool_calls: true,
    },
  ],
};

test("catalog import writes a Codex responses request for callable models", () => {
  const templates = templatesFromCatalog(catalog);
  assert.deepEqual(templatesFromCatalog(catalog), templates);
  assert.deepEqual(templates.map((template) => template.model), ["gpt-6.2-sol", "gpt-6.3-astra"]);

  const sol = templates[0];
  assert.ok(sol);
  assert.equal(sol.name, "gpt-6.2-sol");
  assert.equal(sol.requestHeader.originator, "codex_cli_rs");
  assert.equal(sol.requestHeader["User-Agent"], "codex_cli_rs/0.172.0");
  assert.equal(sol.requestHeader["x-openai-internal-codex-responses-lite"], "true");
  assert.match(sol.requestHeader["session-id"] ?? "", /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(sol.requestHeader["x-client-request-id"], sol.requestHeader["thread-id"]);
  const turn = JSON.parse(sol.requestHeader["x-codex-turn-metadata"] ?? "");
  const metadata = sol.metadata.client_metadata as Record<string, string>;
  assert.equal(metadata.session_id, sol.requestHeader["session-id"]);
  assert.equal(metadata.thread_id, sol.requestHeader["thread-id"]);
  assert.equal(metadata["x-codex-window-id"], sol.requestHeader["x-codex-window-id"]);
  assert.equal(metadata["x-codex-turn-metadata"], sol.requestHeader["x-codex-turn-metadata"]);
  assert.equal(turn.request_kind, "turn");
  assert.equal(turn.session_id, metadata.session_id);
  assert.equal(sol.metadata.prompt_cache_key, metadata.session_id);
  const input = sol.metadata.input as Array<Record<string, unknown>>;
  assert.equal(input[0]?.type, "additional_tools");
  assert.equal(input[0]?.role, "developer");
  const namespaces = input[0]?.tools as Array<Record<string, unknown>>;
  assert.equal(namespaces[0]?.type, "namespace");
  assert.equal(namespaces[0]?.name, "functions");
  const nested = namespaces[0]?.tools as Array<Record<string, unknown>>;
  const exec = nested.find((tool) => tool.name === "exec");
  const format = exec?.format as Record<string, string>;
  assert.equal(exec?.type, "custom");
  assert.equal(format?.type, "grammar");
  assert.equal(format?.syntax, "lark");
  assert.match(format?.definition ?? "", /start: pragma_source/);
  assert.ok((exec?.description as string).length > 20000);
  assert.match(String(exec?.description), /apply_patch/);
  const wait = nested.find((tool) => tool.name === "wait");
  assert.equal(wait?.type, "function");
  assert.match(String(wait?.description), /Script running with cell ID/);
  assert.equal(input[1]?.role, "developer");
  assert.equal((input[1]?.content as Array<{ text: string }>)[0]?.text, "PER-MODEL-INSTRUCTIONS");
  assert.equal((input[1]?.internal_chat_message_metadata_passthrough as { turn_id: string }).turn_id, metadata.turn_id);
  const skills = (input[2]?.content as Array<{ text: string }>)[0]?.text ?? "";
  assert.match(skills, /<skills_instructions>/);
  assert.equal(input.some((item) => item.role === "user"), false);
  assert.equal(sol.metadata.tools, undefined);
  assert.equal(sol.metadata.instructions, undefined);
  assert.equal(sol.metadata.tool_choice, "auto");
  assert.equal(sol.metadata.parallel_tool_calls, false);
  assert.equal(sol.metadata.store, false);
  assert.equal(sol.metadata.stream, true);
  assert.deepEqual(sol.metadata.reasoning, { effort: "low", context: "all_turns" });
  assert.deepEqual(sol.metadata.include, ["reasoning.encrypted_content"]);
  assert.deepEqual(sol.metadata.text, { verbosity: "low" });

  const astra = templates[1];
  assert.ok(astra);
  assert.equal(astra.requestHeader["x-openai-internal-codex-responses-lite"], undefined);
  assert.equal(astra.requestHeader["User-Agent"], "codex_cli_rs/0.172.0");
  assert.deepEqual(astra.metadata.input, []);
  assert.equal(astra.metadata.tools, undefined);
  assert.equal(astra.metadata.instructions, undefined);
  assert.equal(astra.metadata.parallel_tool_calls, true);
  assert.equal(astra.metadata.reasoning, undefined);
  assert.deepEqual(astra.metadata.include, []);
  assert.equal(astra.metadata.text, undefined);
  assert.notEqual(
    (astra.metadata.client_metadata as Record<string, string>)["x-codex-installation-id"],
    "",
  );
  assert.equal(
    (sol.metadata.client_metadata as Record<string, string>)["x-codex-installation-id"],
    (astra.metadata.client_metadata as Record<string, string>)["x-codex-installation-id"],
  );
  assert.notEqual(metadata.session_id, (astra.metadata.client_metadata as Record<string, string>).session_id);
});

test("catalog import sends ultra as max and keeps a versionless Codex user agent", () => {
  const [template] = templatesFromCatalog({
    models: [
      {
        slug: "gpt-ultra",
        display_name: "Ultra",
        visibility: "list",
        supported_in_api: true,
        use_responses_lite: true,
        default_reasoning_level: "ultra",
        default_reasoning_summary: "auto",
      },
    ],
  });
  assert.equal(template?.requestHeader["User-Agent"], "codex_cli_rs");
  assert.deepEqual(template?.metadata.reasoning, { effort: "max", summary: "auto", context: "all_turns" });
});

test("claude templates keep the Claude Code prefix and skip fable", () => {
  assert.deepEqual(claudeProbeTemplates().map((template) => template.model), [
    "claude-opus-5-5",
    "claude-opus-5-6",
    "claude-sonnet-5-5",
    "claude-sonnet-5-6",
  ]);
  const templates = claudeProbeTemplates(["claude-opus-5-6", " fable ", "claude-fable-5", "Fable-5", "claude-sonnet-5-6"]);
  assert.deepEqual(templates.map((template) => template.model), ["claude-opus-5-6", "claude-sonnet-5-6"]);
  const opus = templates[0];
  assert.ok(opus);
  assert.equal(opus.type, "anthropic");
  assert.equal(opus.requestHeader["User-Agent"], "claude-cli/2.1.346 (external, cli)");
  assert.equal(opus.requestHeader["anthropic-version"], "2023-06-01");
  assert.equal(
    opus.requestHeader["anthropic-beta"],
    "claude-code-20250219,interleaved-thinking-2025-05-14,effort-2025-11-24",
  );
  assert.equal(opus.requestHeader["anthropic-client-version"], "2.1.346");
  assert.equal(opus.requestHeader["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal(opus.requestHeader["x-stainless-runtime"], "bun");
  assert.equal(opus.requestHeader["x-app"], "cli");
  assert.equal(opus.metadata.max_tokens, 128000);
  assert.deepEqual(opus.metadata.thinking, { type: "adaptive" });
  assert.deepEqual(opus.metadata.output_config, { effort: "high" });
  assert.equal(opus.metadata.temperature, undefined);
  assert.equal(opus.metadata.top_p, undefined);
  assert.equal(opus.metadata.top_k, undefined);
  const system = opus.metadata.system as Array<{ text: string }>;
  assert.equal(system[0]?.text, "You are Claude Code, Anthropic's official CLI for Claude.");
  assert.ok((system[1]?.text.length ?? 0) > 5000);
  const tools = opus.metadata.tools as Array<{ name: string; description: string }>;
  const bash = tools.find((tool) => tool.name === "Bash");
  assert.ok(bash && bash.description.length > 500);
  assert.equal(tools.some((tool) => tool.name.startsWith("mcp__")), false);
  assert.equal(opus.metadata.messages, undefined);
  const packed = JSON.stringify(templatesFromCatalog(catalog)) + JSON.stringify(claudeProbeTemplates());
  for (const needle of ["ziyou", "wuyu", "venus", "/Users/", "cc-switch-pr-check", "Ghostty", "Asia/Shanghai"]) {
    assert.equal(packed.includes(needle), false, needle);
  }
});

test("catalog import rejects a normal model list", () => {
  assert.throws(() => templatesFromCatalog({ data: [{ id: "gpt-4.1" }] }), /模型目录格式无效/);
});
