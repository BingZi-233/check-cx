import assert from "node:assert/strict";
import test from "node:test";
import { Agent } from "undici";
import type { ResolvedCheckTarget } from "@check-cx/domain";
import { runCheck } from "./run.ts";
import { sanitize } from "./sanitize.ts";

const target: ResolvedCheckTarget = {
  id: "test", name: "test", type: "openai", model: "example", apiStyle: "openai-completions",
  endpoint: "https://api.example.com/v1", apiKey: "AIzaExample-secret_key", requestQuery: null,
  groupName: null, subgroup: null, isMaintenance: false, requestHeaders: null, metadata: null,
};

test("sanitize removes non-sk keys and their URL-encoded forms", () => {
  const key = "AIzaExample+key/123";
  assert.equal(sanitize(`error: ${key} or ${encodeURIComponent(key)}`, key), "error: *** or ***");
});

test("checks reject redirects and redact upstream errors", async (t) => {
  const redirects: Array<RequestRedirect | undefined> = [];
  const dispatchers: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (_input: unknown, init?: RequestInit & { dispatcher?: Agent }) => {
    dispatchers.push(init?.dispatcher);
    redirects.push(init?.redirect);
    if (init?.method === "HEAD") return new Response(null);
    return Response.json({ error: { message: `invalid key ${target.apiKey}`, type: "invalid_request_error" } }, { status: 401 });
  });
  const result = await runCheck(target);
  assert.deepEqual(redirects, ["manual", "error"]);
  assert.ok(dispatchers[0] instanceof Agent);
  assert.equal(dispatchers[1], dispatchers[0]);
  assert.equal(result.status, "error");
  assert.match(result.message, /invalid key \*\*\*/);
  assert.ok(!result.message.includes(target.apiKey));
});

test("legacy private endpoints are rejected before ping or model calls", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null));
  const result = await runCheck({ ...target, endpoint: "http://[::1]/v1" });
  assert.match(result.message, /内网/);
  assert.equal(fetch.mock.callCount(), 0);
});
