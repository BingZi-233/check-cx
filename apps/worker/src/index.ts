import { runChecks } from "@check-cx/checker";
import {
  bumpRevision,
  dropExpiredPartitions,
  ensureMonthPartition,
  getRuntimeSettings,
  insertChallenges,
  insertHistory,
  listBoardSnapshots,
  listCheckTargets,
  loadAvailabilityCounts,
  loadIntelligenceBuckets,
  migrate,
  readTimelines,
  saveAggregateMetrics,
  saveOfficialStatus,
  saveRoundSnapshots,
} from "@check-cx/db";
import {
  availabilityPct,
  emptyAvailability,
  intelligenceFromBuckets,
  pushTimeline,
  statisticsFromTimeline,
  type TimelinePoint,
} from "@check-cx/domain";
import { checkAnthropicStatus, checkOpenAIStatus } from "@check-cx/official-status";

let running = false;
let lastOfficialAt = 0;

function availabilityFrom(counts?: {
  total7: number;
  operational7: number;
  total15: number;
  operational15: number;
  total30: number;
  operational30: number;
}) {
  if (!counts) return emptyAvailability();
  return [
    { period: "7d" as const, totalChecks: counts.total7, operationalCount: counts.operational7, availabilityPct: availabilityPct(counts.operational7, counts.total7) },
    { period: "15d" as const, totalChecks: counts.total15, operationalCount: counts.operational15, availabilityPct: availabilityPct(counts.operational15, counts.total15) },
    { period: "30d" as const, totalChecks: counts.total30, operationalCount: counts.operational30, availabilityPct: availabilityPct(counts.operational30, counts.total30) },
  ];
}

async function refreshAggregates(): Promise<void> {
  const [snapshots, counts, buckets] = await Promise.all([
    listBoardSnapshots(),
    loadAvailabilityCounts(),
    loadIntelligenceBuckets(),
  ]);
  const countById = new Map(counts.map((row) => [row.configId, row]));
  const bucketById = new Map<string, Array<{ difficulty: number; samples: number; passed: number }>>();
  for (const bucket of buckets) {
    const list = bucketById.get(bucket.configId) ?? [];
    list.push(bucket);
    bucketById.set(bucket.configId, list);
  }
  await saveAggregateMetrics(
    snapshots.map((snapshot) => ({
      configId: snapshot.configId,
      availability: availabilityFrom(countById.get(snapshot.configId)),
      intelligence: intelligenceFromBuckets(bucketById.get(snapshot.configId) ?? []),
    })),
  );
}

async function round(): Promise<void> {
  if (running) {
    console.log("[worker] 上一轮尚未结束，跳过本次调度");
    return;
  }
  running = true;
  const started = Date.now();
  try {
    const settings = await getRuntimeSettings();
    const now = new Date();
    const next = new Date(now);
    next.setUTCMonth(next.getUTCMonth() + 1);
    await ensureMonthPartition("check_history", now);
    await ensureMonthPartition("check_history", next);
    await ensureMonthPartition("check_challenges", now);
    await ensureMonthPartition("check_challenges", next);

    const targets = (await listCheckTargets()).filter((target) => !target.isMaintenance);
    console.log(`[worker] 开始检查 ${targets.length} 条配置，并发 ${settings.concurrency}`);
    const results = await runChecks(targets, settings.concurrency);
    const timelines = await readTimelines(results.map((result) => result.id));
    await insertHistory(
      results
        .filter((result) => result.status !== "maintenance")
        .map((result) => ({
          configId: result.id,
          status: result.status,
          latencyMs: result.latencyMs,
          pingLatencyMs: result.pingLatencyMs,
          checkedAt: new Date(result.checkedAt),
          message: result.message,
        })),
    );
    await insertChallenges(
      results.flatMap((result) =>
        result.challenge
          ? [{
              configId: result.id,
              difficulty: result.challenge.difficulty,
              category: result.challenge.category,
              expectedAnswer: result.challenge.expectedAnswer,
              responseExcerpt: result.challenge.responseExcerpt,
              passed: result.challenge.passed,
              latencyMs: result.latencyMs,
              checkedAt: new Date(result.checkedAt),
            }]
          : [],
      ),
    );
    await saveRoundSnapshots(
      results.map((result) => {
        const point: TimelinePoint = {
          status: result.status,
          latencyMs: result.latencyMs,
          pingLatencyMs: result.pingLatencyMs,
          checkedAt: result.checkedAt,
          message: result.message,
        };
        const timeline = pushTimeline(timelines.get(result.id) ?? [], point);
        return {
          configId: result.id,
          name: result.name,
          type: result.type,
          model: result.model,
          groupName: result.groupName,
          endpoint: result.endpoint,
          latest: point,
          timeline,
          statistics: statisticsFromTimeline(timeline),
        };
      }),
    );
    await refreshAggregates();
    const cutoff = new Date(Date.now() - settings.retentionDays * 24 * 60 * 60 * 1000);
    const droppedHistory = await dropExpiredPartitions("check_history", cutoff);
    const droppedChallenges = await dropExpiredPartitions("check_challenges", cutoff);
    if (Date.now() - lastOfficialAt >= settings.officialStatusIntervalSeconds * 1000) {
      await saveOfficialStatus("openai", await checkOpenAIStatus());
      await saveOfficialStatus("anthropic", await checkAnthropicStatus());
      lastOfficialAt = Date.now();
    }
    await bumpRevision();
    console.log(
      `[worker] 完成 ${results.length} 条，用时 ${Date.now() - started}ms，卸分区 history=${droppedHistory} challenges=${droppedChallenges}`,
    );
  } catch (error) {
    console.error("[worker] 本轮失败", error);
  } finally {
    running = false;
  }
}

async function loop(): Promise<void> {
  const started = Date.now();
  await round();
  const settings = await getRuntimeSettings();
  const wait = Math.max(1000, settings.pollIntervalSeconds * 1000 - (Date.now() - started));
  setTimeout(() => {
    void loop();
  }, wait);
}

await migrate();
console.log("[worker] 数据库已就绪");
await loop();
