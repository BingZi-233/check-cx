import assert from "node:assert/strict";
import test from "node:test";
import { authAllowedHosts, authSecret } from "./config.ts";

test("production requires a non-placeholder secret without affecting local development", () => {
  for (const secret of [undefined, "a".repeat(31), "dev-only-change-me-please-32b", "replace-with-at-least-32-characters", "better-auth-secret-12345678901234567890"]) {
    assert.throws(() => authSecret(secret, "production"), /BETTER_AUTH_SECRET/);
    assert.equal(authSecret(secret, "development"), secret);
  }
  assert.equal(authSecret("a".repeat(32), "production"), "a".repeat(32));
});

test("production allows only the configured host and port", () => {
  assert.deepEqual(authAllowedHosts("https://status.example:8443/path", "production"), ["status.example:8443"]);
  assert.throws(() => authAllowedHosts(undefined, "production"), /BETTER_AUTH_URL/);
  assert.throws(() => authAllowedHosts("https://*.example", "production"), /BETTER_AUTH_URL/);
  assert.ok(authAllowedHosts(undefined, "development").includes("localhost:*"));
});
