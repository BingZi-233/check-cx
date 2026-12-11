import assert from "node:assert/strict";
import test from "node:test";
import {
  availabilityPct,
  canManageGroup,
  intelligenceFromBuckets,
  pollIntervalLabel,
  presentPoint,
  statisticsFromTimeline,
  summarizeProviders,
  typesMatch,
} from "./index.ts";

test("statistics ignore error and round like the public API", () => {
  const stats = statisticsFromTimeline([
    { status: "operational", latencyMs: 100, pingLatencyMs: 1, checkedAt: "a", message: "" },
    { status: "degraded", latencyMs: 7000, pingLatencyMs: null, checkedAt: "b", message: "" },
    { status: "failed", latencyMs: null, pingLatencyMs: null, checkedAt: "c", message: "" },
    { status: "error", latencyMs: 10, pingLatencyMs: null, checkedAt: "d", message: "" },
    { status: "validation_failed", latencyMs: 50, pingLatencyMs: null, checkedAt: "e", message: "" },
  ]);
  assert.equal(stats.totalChecks, 5);
  assert.equal(stats.operationalCount, 1);
  assert.equal(stats.failedCount, 1);
  assert.equal(stats.validationFailedCount, 1);
  assert.equal(stats.successRate, 40);
  assert.equal(stats.avgLatencyMs, Math.round((100 + 7000 + 10 + 50) / 4));
});

test("summary skips providers without latest and does not bucket error", () => {
  const summary = summarizeProviders([
    { latest: null },
    { latest: { status: "error", latencyMs: 5, pingLatencyMs: null, checkedAt: "", message: "" } },
    { latest: { status: "maintenance", latencyMs: 20, pingLatencyMs: null, checkedAt: "", message: "" } },
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.operational, 0);
  assert.equal(summary.maintenance, 1);
  assert.equal(summary.avgLatencyMs, Math.round((5 + 20) / 2));
});

test("maintenance overlay rewrites status only", () => {
  const point = presentPoint(
    { status: "operational", latencyMs: 12, pingLatencyMs: 3, checkedAt: "t", message: "ok" },
    true,
  );
  assert.equal(point.status, "maintenance");
  assert.equal(point.latencyMs, 12);
  assert.equal(point.checkedAt, "t");
});

test("availability and intelligence match the old rounding", () => {
  assert.equal(availabilityPct(1, 3), 33.33);
  assert.equal(availabilityPct(0, 0), null);
  const score = intelligenceFromBuckets([
    { difficulty: 1, samples: 5, passed: 4 },
    { difficulty: 5, samples: 4, passed: 4 },
  ]);
  assert.equal(score.d1PassRate, 80);
  assert.equal(score.d5PassRate, null);
  assert.equal(score.totalSamples, 9);
  assert.equal(score.totalScore, 80);
});

test("access and template type rules", () => {
  const admin = { id: "1", email: "a@b.c", role: "admin" as const, groupName: null };
  const member = { id: "2", email: "m@b.c", role: "member" as const, groupName: "alpha" };
  assert.equal(canManageGroup(admin, null), true);
  assert.equal(canManageGroup(member, "alpha"), true);
  assert.equal(canManageGroup(member, "beta"), false);
  assert.equal(canManageGroup(member, null), false);
  assert.equal(typesMatch("openai", "openai", "openai"), true);
  assert.equal(typesMatch("openai", "gemini"), false);
  assert.equal(pollIntervalLabel(270), "270 秒");
  assert.equal(pollIntervalLabel(300), "5 分钟");
});
