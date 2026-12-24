import assert from "node:assert/strict";
import test from "node:test";
import { drizzle } from "drizzle-orm/pg-proxy";
import { emptyStatistics } from "@check-cx/domain";

test("round writes share one transaction and a failure at any step aborts it", async (t) => {
  const events: string[] = [];
  const tables = ["check_history", "check_challenges", "check_snapshots", "data_revision"];
  let failAt = "";
  const tx = drizzle(async (sql) => {
    const table = /^insert into "([^"]+)"/.exec(sql)?.[1];
    assert.ok(table);
    events.push(table);
    if (table === failAt) throw new Error("write failed");
    return { rows: [] };
  });
  // 只有事务对象能执行 SQL。事务外的写入和嵌套事务都会使测试失败。
  const getDb = () => ({
    async transaction(run: (db: typeof tx) => Promise<void>) {
      events.push("begin");
      try {
        await run(tx);
        events.push("commit");
      } catch (error) {
        events.push("rollback");
        throw error;
      }
    },
  });
  const ensureMonthPartition = async (table: string) => { events.push(`ensure ${table}`); };
  t.mock.module("./client.ts", { namedExports: { getDb, getSql: assert.fail } });
  t.mock.module("./partitions.ts", { namedExports: { ensureMonthPartition } });
  const { saveRoundResults } = await import("./history.ts");

  const checkedAt = new Date("2026-12-01T00:00:00Z");
  const configId = "test";
  const latest = { status: "operational" as const, latencyMs: 1, pingLatencyMs: 2, checkedAt: checkedAt.toISOString(), message: "ok" };
  const round = {
    history: [{ configId, ...latest, checkedAt }],
    challenges: [{ configId, category: "test", expectedAnswer: "1", responseExcerpt: "1", passed: true, latencyMs: 1, checkedAt }],
    snapshots: [{
      configId, name: "test", type: "openai", model: "test", groupName: null, subgroup: null,
      endpoint: "https://provider.example", latest, timeline: [latest], statistics: emptyStatistics(),
    }],
  };
  const start = ["ensure check_history", "ensure check_challenges", "begin"];
  for (const [index, table] of tables.entries()) {
    failAt = table;
    events.length = 0;
    await assert.rejects(saveRoundResults(round), /Failed query|write failed/);
    assert.deepEqual(events, [...start, ...tables.slice(0, index + 1), "rollback"]);
  }
  failAt = "";
  events.length = 0;
  await saveRoundResults(round);
  assert.deepEqual(events, [...start, ...tables, "commit"]);
});
