import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import type * as db from "@check-cx/db";

test("worker skips a busy lock, releases the connection and retries settings and round write failures", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(process, "loadEnvFile", () => {});
  const logs = t.mock.method(console, "error", () => {});
  const failures = () => logs.mock.calls.filter((call) => String(call.arguments[0]).startsWith("[worker]")).length;
  let acquired = false;
  const queries: string[] = [];
  const conn = Object.assign(async ([sql]: TemplateStringsArray) => {
    queries.push(sql);
    return [{ acquired }];
  }, { release: t.mock.fn() });
  const getSql = () => ({ reserve: async () => conn });
  let offline = true;
  const getRuntimeSettings = async () => {
    if (offline) throw new Error("offline");
    return { concurrency: 2, pollIntervalSeconds: 60, retentionDays: 30, officialStatusIntervalSeconds: 60 };
  };
  const result = {
    id: "test", name: "test", type: "openai", model: "test", endpoint: "https://provider.example",
    groupName: null, subgroup: null, status: "operational", latencyMs: 1, pingLatencyMs: 2,
    checkedAt: "2026-12-01T00:00:00Z", message: "ok",
    challenge: { category: "test", expectedAnswer: "1", responseExcerpt: "1", passed: true },
  };
  const runChecks = t.mock.fn(async () => [result]);
  const saveRoundResults = t.mock.fn(async (round: Parameters<typeof db.saveRoundResults>[0]) => {
    assert.deepEqual(round.history.map((row) => row.configId), [result.id]);
    assert.deepEqual(round.challenges.map((row) => row.configId), [result.id]);
    assert.deepEqual(round.snapshots[0].timeline, [round.snapshots[0].latest]);
    if (runChecks.mock.callCount() === 1) throw new Error("rollback");
  });
  const saveAggregateMetrics = t.mock.fn();
  const dropExpiredPartitions = t.mock.fn(async () => 0);
  const saveOfficialStatus = t.mock.fn();
  t.mock.module("@check-cx/checker", { namedExports: { runChecks } });
  t.mock.module("@check-cx/official-status", { namedExports: {
    checkOpenAIStatus: async () => ({}), checkAnthropicStatus: async () => ({}),
  } });
  t.mock.module("@check-cx/db", { namedExports: {
    getSql, getRuntimeSettings, saveRoundResults, saveAggregateMetrics, dropExpiredPartitions, saveOfficialStatus,
    ensureMonthPartition: async () => {}, listCheckTargets: async () => [{ isMaintenance: false }],
    readTimelines: async () => new Map(), listBoardSnapshots: async () => [], loadAvailabilityCounts: async () => [],
  } });
  await import("./index.ts");
  assert.equal(queries.length, 1);
  assert.match(queries[0], /pg_try_advisory_lock/);
  assert.equal(conn.release.mock.callCount(), 1);
  assert.equal(failures(), 1);
  acquired = true;
  t.mock.timers.tick(10_000);
  await setImmediate();
  assert.equal(failures(), 2);
  assert.match(queries[2], /pg_advisory_unlock/);
  assert.equal(conn.release.mock.callCount(), 2);

  offline = false;
  t.mock.timers.tick(10_000);
  await setImmediate();
  assert.equal(failures(), 3);
  assert.match(String(logs.mock.calls.at(-1)?.arguments[1]), /rollback/);
  assert.match(queries[4], /pg_advisory_unlock/);
  assert.equal(conn.release.mock.callCount(), 3);
  assert.equal(saveAggregateMetrics.mock.callCount(), 0);
  assert.equal(dropExpiredPartitions.mock.callCount(), 0);
  assert.equal(saveOfficialStatus.mock.callCount(), 0);

  t.mock.timers.tick(9_999);
  await setImmediate();
  assert.equal(runChecks.mock.callCount(), 1);
  t.mock.timers.tick(1);
  await setImmediate();
  assert.equal(runChecks.mock.callCount(), 2);
  assert.equal(saveRoundResults.mock.callCount(), 2);
  assert.equal(failures(), 3);
  assert.equal(saveAggregateMetrics.mock.callCount(), 1);
  assert.equal(dropExpiredPartitions.mock.callCount(), 2);
  assert.equal(saveOfficialStatus.mock.callCount(), 2);
  assert.equal(conn.release.mock.callCount(), 4);
});
