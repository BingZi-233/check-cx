import assert from "node:assert/strict";
import test from "node:test";
import { isPublicMaintenancePath } from "../lib/maintenance.ts";
import { isSameOriginRequest, requestOrigin } from "../lib/request-origin.ts";

test("configured origin wins over host headers and rejects conflicting sources", (t) => {
  const original = process.env.BETTER_AUTH_URL;
  t.after(() => {
    if (original === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = original;
  });
  const trusted = "https://status.example:8443";
  process.env.BETTER_AUTH_URL = trusted + "/auth";
  const request = (headers: Record<string, string> = {}) => new Request("http://localhost:3000/api/admin", {
    headers: { host: "other.example", "x-forwarded-host": "other.example", ...headers },
  });
  assert.equal(requestOrigin(request()), trusted);
  assert.ok(isSameOriginRequest(request()));
  assert.ok(isSameOriginRequest(request({ "sec-fetch-site": "none" })));
  assert.ok(isSameOriginRequest(request({ "sec-fetch-site": "same-origin", origin: trusted, referer: trusted + "/admin" })));
  for (const headers of [
    { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" },
    { origin: "https://other.example" }, { origin: "null" }, { referer: "bad" },
    { origin: trusted, referer: "https://status.example/admin" },
  ] as Record<string, string>[]) {
    assert.equal(isSameOriginRequest(request(headers)), false);
  }
  process.env.BETTER_AUTH_URL = "file:///tmp";
  assert.equal(requestOrigin(request()), "http://localhost:3000");
});

test("maintenance covers an empty path and keeps admin, auth and site routes accessible", () => {
  for (const path of ["", "/", "/group/test"]) assert.ok(isPublicMaintenancePath(path));
  for (const path of ["/admin", "/admin/login", "/api/admin", "/api/auth/session", "/api/site/logo"]) {
    assert.equal(isPublicMaintenancePath(path), false);
  }
});

test("Umami timeouts report a connection failure even after receiving headers", async (t) => {
  const getRuntimeSettings = async () => ({ url: "https://example.com", websiteId: "example", apiKey: "test" });
  t.mock.module("@check-cx/db", { namedExports: { getRuntimeSettings } });
  const timeout = t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort());
  t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const { loadVisitReport } = await import("../lib/umami-analytics.ts");
  const report = await loadVisitReport("7d");
  assert.equal(timeout.mock.calls[0].arguments[0], 10_000);
  assert.equal(report.status, "error");
  assert.equal(report.message, "无法连接 Umami");
});
