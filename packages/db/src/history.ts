import { getDb, getSql } from "./client.ts";
import { ensureMonthPartition } from "./partitions.ts";
import { checkChallenges, checkHistory } from "./schema.ts";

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
  difficulty: number;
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

export async function insertHistory(rows: HistoryInsert[]): Promise<void> {
  if (rows.length === 0) return;
  await ensureFor("check_history", rows.map((row) => row.checkedAt));
  await getDb().insert(checkHistory).values(
    rows.map((row) => ({
      configId: row.configId,
      status: row.status,
      latencyMs: row.latencyMs,
      pingLatencyMs: row.pingLatencyMs,
      checkedAt: row.checkedAt,
      message: row.message,
    })),
  );
}

export async function insertChallenges(rows: ChallengeInsert[]): Promise<void> {
  if (rows.length === 0) return;
  await ensureFor("check_challenges", rows.map((row) => row.checkedAt));
  await getDb().insert(checkChallenges).values(rows);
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

export interface IntelligenceBucket {
  configId: string;
  difficulty: number;
  samples: number;
  passed: number;
}

export async function loadIntelligenceBuckets(): Promise<IntelligenceBucket[]> {
  return getSql()<IntelligenceBucket[]>`
    SELECT
      config_id AS "configId",
      difficulty::int AS difficulty,
      COUNT(*)::int AS samples,
      COUNT(*) FILTER (WHERE passed)::int AS passed
    FROM check_challenges
    WHERE checked_at > now() - interval '30 days'
    GROUP BY config_id, difficulty
  `;
}
