import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runChecks } from "@check-cx/checker";
import {
  dropExpiredPartitions,
  ensureMonthPartition,
  getRuntimeSettings,
  getSql,
  listBoardSnapshots,
  listCheckTargets,
  loadAvailabilityCounts,
  readTimelines,
  saveAggregateMetrics,
  saveOfficialStatus,
  saveRoundResults,
} from "@check-cx/db";
import {
  availabilityPct,
  emptyAvailability,
  pushTimeline,
  statisticsFromTimeline,
  type TimelinePoint,
} from "@check-cx/domain";
import { checkAnthropicStatus, checkOpenAIStatus } from "@check-cx/official-status";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const envLocal = join(root, ".env.local");
const envFile = join(root, ".env");
if (existsSync(envLocal)) process.loadEnvFile(envLocal);
else if (existsSync(envFile)) process.loadEnvFile(envFile);

const WORKER_LOCK_ID = "7481903216054322";
const RETRY_DELAY_MS = 10_000;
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
  const [snapshots, counts] = await Promise.all([
    listBoardSnapshots(),
    loadAvailabilityCounts(),
  ]);
  const countById = new Map(counts.map((row) => [row.configId, row]));
  await saveAggregateMetrics(
    snapshots.map((snapshot) => ({
      configId: snapshot.configId,
      availability: availabilityFrom(countById.get(snapshot.configId)),
    })),
  );
}

async function round(): Promise<void> {
  const conn = await getSql().reserve();
  let locked = false;
  const started = Date.now();
  try {
    const [row] = await conn<{ acquired: boolean }[]>`SELECT pg_try_advisory_lock(${WORKER_LOCK_ID}::bigint) AS acquired`;
    locked = row.acquired;
    if (!locked) {
      console.log("[worker] 其他 worker 正在检查，跳过本轮");
      return;
    }
    const settings = await getRuntimeSettings();
    const now = new Date();
    const next = new Date(now);
    next.setUTCMonth(next.getUTCMonth() + 1);
    await ensureMonthPartition("check_history", now);
    await ensureMonthPartition("check_history", next);
    await ensureMonthPartition("check_challenges", now);
    await ensureMonthPartition("check_challenges", next);

    const targets = (await listCheckTargets()).filter((target) => !target.isMaintenance);
    console.log(`[worker] 开始检查 ${targets.length} 个模型，并发 ${settings.concurrency}`);
    const results = await runChecks(targets, settings.concurrency);
    const timelines = await readTimelines(results.map((result) => result.id));
    await saveRoundResults({
      history: results
        .filter((result) => result.status !== "maintenance")
        .map((result) => ({
          configId: result.id,
          status: result.status,
          latencyMs: result.latencyMs,
          pingLatencyMs: result.pingLatencyMs,
          checkedAt: new Date(result.checkedAt),
          message: result.message,
        })),
      challenges: results.flatMap((result) =>
        result.challenge
          ? [{
              configId: result.id,
              category: result.challenge.category,
              expectedAnswer: result.challenge.expectedAnswer,
              responseExcerpt: result.challenge.responseExcerpt,
              passed: result.challenge.passed,
              latencyMs: result.latencyMs,
              checkedAt: new Date(result.checkedAt),
            }]
          : [],
      ),
      snapshots: results.map((result) => {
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
          subgroup: result.subgroup,
          endpoint: result.endpoint,
          latest: point,
          timeline,
          statistics: statisticsFromTimeline(timeline),
        };
      }),
    });
    await refreshAggregates();
    const cutoff = new Date(Date.now() - settings.retentionDays * 24 * 60 * 60 * 1000);
    const droppedHistory = await dropExpiredPartitions("check_history", cutoff);
    const droppedChallenges = await dropExpiredPartitions("check_challenges", cutoff);
    if (Date.now() - lastOfficialAt >= settings.officialStatusIntervalSeconds * 1000) {
      await saveOfficialStatus("openai", await checkOpenAIStatus());
      await saveOfficialStatus("anthropic", await checkAnthropicStatus());
      lastOfficialAt = Date.now();
    }
    console.log(
      `[worker] 完成 ${results.length} 条，用时 ${Date.now() - started}ms，卸分区 history=${droppedHistory} challenges=${droppedChallenges}`,
    );
  } finally {
    try {
      if (locked) await conn`SELECT pg_advisory_unlock(${WORKER_LOCK_ID}::bigint)`;
    } finally {
      conn.release();
    }
  }
}

async function loop(): Promise<void> {
  let wait = RETRY_DELAY_MS;
  try {
    const started = Date.now();
    await round();
    const settings = await getRuntimeSettings();
    wait = Math.max(1000, settings.pollIntervalSeconds * 1000 - (Date.now() - started));
  } catch (error) {
    console.error("[worker] 本轮失败，10 秒后重试", error);
  }
  setTimeout(() => {
    void loop();
  }, wait);
}

console.log("[worker] 启动检查服务");
await loop();
