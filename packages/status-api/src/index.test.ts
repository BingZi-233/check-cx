import assert from "node:assert/strict";
import test from "node:test";
import { emptyStatistics } from "@check-cx/domain";

test("status filters share one snapshot per revision and recover from failed reads", async (t) => {
  let revision = "one";
  const readRevision = t.mock.fn(async () => revision);
  const listStatusSnapshots = t.mock.fn(async () => [{
    configId: "1", name: "example", type: "openai", model: "c", groupName: "a:b",
    endpoint: "https://api.example.com/v1", latest: null, timeline: [], statistics: emptyStatistics(),
  }]);
  const getRuntimeSettings = t.mock.fn(async () => ({ pollIntervalSeconds: 60 }));
  t.mock.module("@check-cx/db", { namedExports: { readRevision, listStatusSnapshots, getRuntimeSettings } });
  const { loadStatus } = await import("./index.ts");
  const [first, same, other] = await Promise.all([
    loadStatus("a:b", "c"), loadStatus("a:b", "c"), loadStatus("a", "b:c"),
  ]);
  assert.equal(readRevision.mock.callCount(), 1);
  assert.deepEqual(first, same);
  assert.equal(first.body.providers[0].endpoint, "https://api.example.com/v1");
  assert.equal(other.body.summary.total, 0);
  for (let i = 0; i < 35; i++) await loadStatus(String(i), null);
  assert.equal(listStatusSnapshots.mock.callCount(), 1);
  assert.equal(getRuntimeSettings.mock.callCount(), 1);
  revision = "two";
  listStatusSnapshots.mock.mockImplementationOnce(async () => { throw new Error("offline"); });
  await assert.rejects(loadStatus(null, null), /offline/);
  assert.equal((await loadStatus(null, null)).body.summary.total, 1);
  assert.equal(listStatusSnapshots.mock.callCount(), 3);
});
