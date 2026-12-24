import { getDb, getSql, type Transaction } from "./client.ts";
import { ensureMonthPartition } from "./partitions.ts";
import { bumpRevision } from "./revision.ts";
import { checkChallenges, checkHistory } from "./schema.ts";
import { saveRoundSnapshots, type RoundSnapshot } from "./snapshots.ts";

export interface HistoryInsert {
  configId: string;
  status: string;
  latencyMs: number | null;
  pingLatencyMs: number | null;
  checkedAt: Date;
  message: string;
}

export interface ChallengeInsert {
  configId: string;
  category: string;
  expectedAnswer: string;
  responseExcerpt: string | null;
  passed: boolean;
  latencyMs: number | null;
  checkedAt: Date;
}

async function ensureFor(table: "check_history" | "check_challenges", dates: Date[]): Promise<void> {
  const seen = new Set<string>();
  for (const date of dates) {
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    await ensureMonthPartition(table, date);
  }
}

export async function insertHistory(rows: HistoryInsert[], tx?: Transaction): Promise<void> {
  if (rows.length === 0) return;
  if (!tx) await ensureFor("check_history", rows.map((row) => row.checkedAt));
  await (tx ?? getDb()).insert(checkHistory).values(rows);
}

export async function insertChallenges(rows: ChallengeInsert[], tx?: Transaction): Promise<void> {
  if (rows.length === 0) return;
  if (!tx) await ensureFor("check_challenges", rows.map((row) => row.checkedAt));
  await (tx ?? getDb()).insert(checkChallenges).values(rows);
}

export async function saveRoundResults({ history, challenges, snapshots }: {
  history: HistoryInsert[];
  challenges: ChallengeInsert[];
  snapshots: RoundSnapshot[];
}): Promise<void> {
  // 按实际检查时间提前建分区，避免在写入事务中通过其他连接执行 DDL。
  await ensureFor("check_history", history.map((row) => row.checkedAt));
  await ensureFor("check_challenges", challenges.map((row) => row.checkedAt));
  await getDb().transaction(async (tx) => {
    await insertHistory(history, tx);
    await insertChallenges(challenges, tx);
    await saveRoundSnapshots(snapshots, tx);
    await bumpRevision(tx);
  });
}

export interface AvailabilityCount {
  configId: string;
  total7: number;
  operational7: number;
  total15: number;
  operational15: number;
  total30: number;
  operational30: number;
}

export async function loadAvailabilityCounts(): Promise<AvailabilityCount[]> {
  return getSql()<AvailabilityCount[]>`
    SELECT
      config_id AS "configId",
      COUNT(*) FILTER (WHERE checked_at > now() - interval '7 days')::int AS "total7",
      COUNT(*) FILTER (WHERE checked_at > now() - interval '7 days' AND status IN ('operational', 'degraded'))::int AS "operational7",
      COUNT(*) FILTER (WHERE checked_at > now() - interval '15 days')::int AS "total15",
      COUNT(*) FILTER (WHERE checked_at > now() - interval '15 days' AND status IN ('operational', 'degraded'))::int AS "operational15",
      COUNT(*)::int AS "total30",
      COUNT(*) FILTER (WHERE status IN ('operational', 'degraded'))::int AS "operational30"
    FROM check_history
    WHERE checked_at > now() - interval '30 days'
    GROUP BY config_id
  `;
}
