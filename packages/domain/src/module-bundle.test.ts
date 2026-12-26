import assert from "node:assert/strict";
import test from "node:test";
import {
  connectionBundle, connectionsFromBundle, groupBundle, groupsFromBundle, notificationBundle, notificationsFromBundle,
  parseImportBundle, settingsBundle, settingsFromBundle, siteBundle, siteFromBundle, userBundle, usersFromBundle, visitsBundle,
} from "./module-bundle.ts";

const connection = {
  id: "11111111-1111-4111-8111-111111111111",
  type: "openai" as const,
  apiStyle: "openai-responses" as const,
  endpoint: "https://example.com/v1",
  requestQuery: "bate=true",
  apiKey: "secret-key",
  enabled: true,
  isMaintenance: false,
  groupName: "Packy",
  subgroup: "Codex",
  models: [{ name: "gpt-6.2-sol", enabled: true, templateId: "22222222-2222-4222-8222-222222222222", templateName: "gpt-6.2-sol" }],
};

test("connection bundle round-trips and allows a connection with no models", () => {
  const emptyModels = { ...connection, id: undefined, apiKey: "other-key", models: [] };
  const bundle = connectionBundle([connection, emptyModels]);
  const parsed = connectionsFromBundle(bundle);
  assert.equal(parsed[0]?.apiKey, "secret-key");
  assert.deepEqual(parsed[1]?.models, []);
  assert.equal(parsed[0]?.endpoint, "https://example.com/v1");
});

test("connection bundle rejects the wrong module, duplicates, and an empty file", () => {
  assert.throws(() => connectionsFromBundle({ version: 1, module: "groups", connections: [connection] }), /连接包格式无效/);
  assert.throws(() => connectionsFromBundle(connectionBundle([])), /文件里没有连接/);
  assert.throws(() => connectionsFromBundle(connectionBundle([connection, { ...connection, id: "33333333-3333-4333-8333-333333333333" }])), /重复的连接/);
});

test("group, notification, and user bundles round-trip", () => {
  assert.deepEqual(groupsFromBundle(groupBundle([{ id: connection.id, groupName: "Packy", websiteUrl: "https://example.com", tags: "a,b" }]))[0]?.websiteUrl, "https://example.com/");
  assert.equal(notificationsFromBundle(notificationBundle([{ message: "维护", isActive: true, level: "warning" }]))[0]?.level, "warning");
  assert.equal(usersFromBundle(userBundle([{ email: "Admin@Example.com", isActive: true }]))[0]?.email, "admin@example.com");
});

test("site and settings bundles keep secrets and reject a visits payload", () => {
  const site = siteFromBundle(siteBundle({
    title: "Check CX", description: "监控", footerText: "", footerLinks: [], themeColor: "#1f7a5a",
    maintenanceEnabled: false, maintenanceMessage: "", logo: { url: "https://example.com/logo.png" }, favicon: null,
  }));
  assert.equal(site.logo && "url" in site.logo ? site.logo.url : "", "https://example.com/logo.png");
  const settings = settingsFromBundle(settingsBundle({
    pollIntervalSeconds: 270, concurrency: 30, retentionDays: 30, officialStatusIntervalSeconds: 300,
    umamiUrl: "https://analyze.example.com", umamiWebsiteId: "11111111-1111-4111-8111-111111111111", umamiApiKey: "umami-secret",
    umamiTrackerEnabled: true, umamiRecorderEnabled: false,
  }));
  assert.equal(settings.umamiApiKey, "umami-secret");
  assert.throws(() => parseImportBundle(visitsBundle({ status: "ready" }), "settings"), /运行设置包格式无效/);
});
