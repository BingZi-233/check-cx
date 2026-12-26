import assert from "node:assert/strict";
import test from "node:test";
import { officialReadouts } from "../components/status/readout.ts";

test("officialReadouts lists OpenAI then Anthropic and speaks to visitors", () => {
  const checkedAt = "2026-12-24T00:00:00.000Z";
  const ordered = officialReadouts({
    anthropic: { status: "operational", message: "All Systems Operational", checkedAt },
    openai: { status: "operational", message: "所有系统正常运行", checkedAt },
  });
  assert.deepEqual(ordered.map((row) => row.id), ["openai", "anthropic"]);
  assert.equal(ordered[0].name, "OpenAI");
  assert.equal(ordered[0].href, "https://status.openai.com/");
  assert.equal(ordered[0].label, "正常");
  assert.equal(ordered[0].message, "所有系统正常运行");
  assert.equal(ordered[1].name, "Anthropic");
  assert.equal(ordered[1].href, "https://status.claude.com/");
  assert.equal(ordered[1].message, "所有系统正常运行");
  assert.equal(ordered[1].checkedAt, checkedAt);

  const missing = officialReadouts({
    openai: { status: "operational", message: "所有系统正常运行", checkedAt },
  });
  assert.equal(missing[1].id, "anthropic");
  assert.equal(missing[1].status, "unknown");
  assert.equal(missing[1].label, "未知");
  assert.equal(missing[1].message, "还没有官方状态。");
  assert.equal(missing[1].checkedAt, null);

  const failed = officialReadouts({
    openai: { status: "unknown", message: "HTTP 403", checkedAt },
    anthropic: { status: "unknown", message: "检查超时", checkedAt },
  });
  assert.equal(failed[0].label, "未知");
  assert.equal(failed[0].message, "暂时读不到官方状态。");
  assert.equal(failed[1].message, "暂时读不到官方状态。");
  assert.equal(officialReadouts({
    openai: { status: "unknown", message: "检查失败", checkedAt },
    anthropic: { status: "operational", message: "All Systems Operational", checkedAt },
  })[0].message, "暂时读不到官方状态。");

  const incident = officialReadouts({
    openai: { status: "down", message: "故障: Chat Completions", checkedAt },
    anthropic: { status: "degraded", message: "Partial System Outage", checkedAt },
  });
  assert.equal(incident[0].label, "中断");
  assert.equal(incident[0].message, "故障: Chat Completions");
  assert.equal(incident[1].label, "降级");
  assert.equal(incident[1].message, "Partial System Outage");
});
