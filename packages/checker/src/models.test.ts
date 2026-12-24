import assert from "node:assert/strict";
import test from "node:test";
import { listProviderModels } from "./models.ts";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

test("openai lists unique sorted ids and keeps the base query", async (t) => {
  const seen: { url: string; authorization: string | null }[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    seen.push({ url: String(input), authorization: headers.get("authorization") });
    return jsonResponse({ data: [{ id: "b" }, { id: "a" }, { id: "a" }, { id: 1 }, {}] });
  });
  const models = await listProviderModels({
    type: "openai",
    apiStyle: "chat",
    baseURL: "https://example.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-08-01",
    apiKey: "sk-test-secret",
  });
  assert.deepEqual(models, ["a", "b"]);
  assert.equal(
    seen[0].url,
    "https://example.openai.azure.com/openai/deployments/gpt-4o/models?api-version=2024-08-01",
  );
  assert.equal(seen[0].authorization, "Bearer sk-test-secret");
  assert.equal(seen[0].url.includes("sk-test-secret"), false);
});

test("model listing appends the connection request query", async (t) => {
  let seen = "";
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    seen = String(input);
    return jsonResponse({ data: [{ id: "claude-opus-5-5" }] });
  });
  const models = await listProviderModels({
    type: "anthropic",
    apiStyle: "native",
    baseURL: "https://cf.api.fan/v1",
    requestQuery: "bate=true",
    apiKey: "sk-test-secret",
  });
  assert.deepEqual(models, ["claude-opus-5-5"]);
  assert.equal(seen, "https://cf.api.fan/v1/models?bate=true");
});

test("anthropic pages with after_id", async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    urls.push(String(input));
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("x-api-key"), "anthropic-secret-key");
    assert.equal(headers.get("anthropic-version"), "2023-06-01");
    if (urls.length === 1) {
      return jsonResponse({ data: [{ id: "claude-b" }], has_more: true, last_id: "claude-b" });
    }
    return jsonResponse({ data: [{ id: "claude-a" }], has_more: false, last_id: "claude-a" });
  });
  const models = await listProviderModels({
    type: "anthropic",
    apiStyle: "native",
    baseURL: "https://api.anthropic.com/v1/messages",
    apiKey: "anthropic-secret-key",
  });
  assert.deepEqual(models, ["claude-a", "claude-b"]);
  assert.equal(urls[0], "https://api.anthropic.com/v1/models");
  assert.equal(urls[1], "https://api.anthropic.com/v1/models?after_id=claude-b");
});

test("gemini native strips the models prefix and keeps generateContent", async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    urls.push(String(input));
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("x-goog-api-key"), "AIzaSyTestKey123456");
    if (urls.length === 1) {
      return jsonResponse({
        models: [
          { name: "models/gemini-2.0-flash", supportedGenerationMethods: ["generateContent", "countTokens"] },
          { name: "models/embedding-001", supportedGenerationMethods: ["embedContent"] },
        ],
        nextPageToken: "page-2",
      });
    }
    return jsonResponse({
      models: [{ name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] }],
    });
  });
  const models = await listProviderModels({
    type: "gemini",
    apiStyle: "native",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
    apiKey: "AIzaSyTestKey123456",
  });
  assert.deepEqual(models, ["gemini-2.0-flash", "gemini-2.5-pro"]);
  assert.equal(urls[0], "https://generativelanguage.googleapis.com/v1beta/models");
  assert.equal(urls[1], "https://generativelanguage.googleapis.com/v1beta/models?pageToken=page-2");
});

test("provider errors do not include the api key", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("bad key super-secret-key-value", { status: 401 }));
  await assert.rejects(
    () =>
      listProviderModels({
        type: "openai",
        apiStyle: "openai-responses",
        baseURL: "https://api.openai.com/v1",
        apiKey: "super-secret-key-value",
      }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /401/);
      assert.equal(error.message.includes("super-secret-key-value"), false);
      return true;
    },
  );
});

test("only http and https base URLs are allowed", async () => {
  await assert.rejects(
    () =>
      listProviderModels({
        type: "openai",
        apiStyle: "chat",
        baseURL: "ftp://files.example/v1",
        apiKey: "sk-test-secret",
      }),
    /http 或 https/,
  );
});

test("falls back to /v1/models on 404 for gateway base URLs", async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    urls.push(String(input));
    if (String(input) === "https://api.minimax.cn/v1/models") {
      return jsonResponse({ data: [{ id: "MiniMax-M2" }], has_more: false });
    }
    return new Response("404 page not found", { status: 404 });
  });
  const models = await listProviderModels({
    type: "anthropic",
    apiStyle: "native",
    baseURL: "https://api.minimax.cn/anthropic",
    apiKey: "minimax-secret-key",
  });
  assert.deepEqual(models, ["MiniMax-M2"]);
  assert.deepEqual(urls, [
    "https://api.minimax.cn/anthropic/models",
    "https://api.minimax.cn/anthropic/v1/models",
    "https://api.minimax.cn/v1/models",
  ]);
});
