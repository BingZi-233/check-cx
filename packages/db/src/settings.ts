import { eq } from "drizzle-orm";
import {
  clampConcurrency,
  clampOfficialIntervalSeconds,
  clampPollIntervalSeconds,
  clampRetentionDays,
  DEFAULT_CONCURRENCY,
  DEFAULT_OFFICIAL_STATUS_INTERVAL_SECONDS,
  DEFAULT_POLL_INTERVAL_SECONDS,
  DEFAULT_RETENTION_DAYS,
} from "@check-cx/domain";
import { getDb } from "./client.ts";
import { runtimeSettings } from "./schema.ts";

export interface RuntimeSettings {
  pollIntervalSeconds: number;
  concurrency: number;
  retentionDays: number;
  officialStatusIntervalSeconds: number;
}

function fromEnv(): RuntimeSettings {
  return {
    pollIntervalSeconds: clampPollIntervalSeconds(
      Number(process.env.CHECK_POLL_INTERVAL_SECONDS ?? DEFAULT_POLL_INTERVAL_SECONDS),
    ),
    concurrency: clampConcurrency(Number(process.env.CHECK_CONCURRENCY ?? DEFAULT_CONCURRENCY)),
    retentionDays: clampRetentionDays(Number(process.env.HISTORY_RETENTION_DAYS ?? DEFAULT_RETENTION_DAYS)),
    officialStatusIntervalSeconds: clampOfficialIntervalSeconds(
      Number(process.env.OFFICIAL_STATUS_CHECK_INTERVAL_SECONDS ?? DEFAULT_OFFICIAL_STATUS_INTERVAL_SECONDS),
    ),
  };
}

export async function getRuntimeSettings(): Promise<RuntimeSettings> {
  const rows = await getDb().select().from(runtimeSettings).where(eq(runtimeSettings.id, 1)).limit(1);
  const row = rows[0];
  if (!row) return fromEnv();
  return {
    pollIntervalSeconds: clampPollIntervalSeconds(row.pollIntervalSeconds),
    concurrency: clampConcurrency(row.concurrency),
    retentionDays: clampRetentionDays(row.retentionDays),
    officialStatusIntervalSeconds: clampOfficialIntervalSeconds(row.officialStatusIntervalSeconds),
  };
}

export async function saveRuntimeSettings(next: RuntimeSettings): Promise<void> {
  const value = {
    pollIntervalSeconds: clampPollIntervalSeconds(next.pollIntervalSeconds),
    concurrency: clampConcurrency(next.concurrency),
    retentionDays: clampRetentionDays(next.retentionDays),
    officialStatusIntervalSeconds: clampOfficialIntervalSeconds(next.officialStatusIntervalSeconds),
    updatedAt: new Date(),
  };
  await getDb()
    .insert(runtimeSettings)
    .values({ id: 1, ...value })
    .onConflictDoUpdate({ target: runtimeSettings.id, set: value });
}
