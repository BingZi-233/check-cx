import { eq } from "drizzle-orm";
import { clampConcurrency, clampOfficialIntervalSeconds, clampPollIntervalSeconds, clampRetentionDays, DEFAULT_CONCURRENCY, DEFAULT_OFFICIAL_STATUS_INTERVAL_SECONDS, DEFAULT_POLL_INTERVAL_SECONDS, DEFAULT_RETENTION_DAYS, DEFAULT_UMAMI_URL, normalizeAnalyticsConfig, type AnalyticsConfig, type SettingsBundle } from "@check-cx/domain";
import { getDb } from "./client.ts";
import { runtimeSettings } from "./schema.ts";
export interface RuntimeSettings extends AnalyticsConfig {
  pollIntervalSeconds: number; concurrency: number; retentionDays: number; officialStatusIntervalSeconds: number;
}
const emptyAnalytics = (): AnalyticsConfig => ({ url: DEFAULT_UMAMI_URL, websiteId: "", apiKey: "", trackerEnabled: true, recorderEnabled: false });
function runtimeValues(input: Pick<RuntimeSettings, "pollIntervalSeconds" | "concurrency" | "retentionDays" | "officialStatusIntervalSeconds">) {
  return {
    pollIntervalSeconds: clampPollIntervalSeconds(input.pollIntervalSeconds),
    concurrency: clampConcurrency(input.concurrency),
    retentionDays: clampRetentionDays(input.retentionDays),
    officialStatusIntervalSeconds: clampOfficialIntervalSeconds(input.officialStatusIntervalSeconds),
  };
}
function fromEnv(): RuntimeSettings {
  return {
    ...runtimeValues({
      pollIntervalSeconds: Number(process.env.CHECK_POLL_INTERVAL_SECONDS ?? DEFAULT_POLL_INTERVAL_SECONDS),
      concurrency: Number(process.env.CHECK_CONCURRENCY ?? DEFAULT_CONCURRENCY),
      retentionDays: Number(process.env.HISTORY_RETENTION_DAYS ?? DEFAULT_RETENTION_DAYS),
      officialStatusIntervalSeconds: Number(process.env.OFFICIAL_STATUS_CHECK_INTERVAL_SECONDS ?? DEFAULT_OFFICIAL_STATUS_INTERVAL_SECONDS),
    }),
    ...normalizeAnalyticsConfig(emptyAnalytics(), false),
  };
}
export async function getRuntimeSettings(): Promise<RuntimeSettings> {
  const row = (await getDb().select().from(runtimeSettings).where(eq(runtimeSettings.id, 1)).limit(1))[0];
  if (!row) return fromEnv();
  return {
    ...runtimeValues(row),
    ...normalizeAnalyticsConfig({ url: row.umamiUrl, websiteId: row.umamiWebsiteId, apiKey: row.umamiApiKey, trackerEnabled: row.umamiTrackerEnabled, recorderEnabled: row.umamiRecorderEnabled }, false),
  };
}
export async function saveRuntimeSettings(next: RuntimeSettings): Promise<void> {
  const analytics = normalizeAnalyticsConfig(next);
  const value = { ...runtimeValues(next), umamiUrl: analytics.url, umamiWebsiteId: analytics.websiteId, umamiApiKey: analytics.apiKey, umamiTrackerEnabled: analytics.trackerEnabled, umamiRecorderEnabled: analytics.recorderEnabled, updatedAt: new Date() };
  await getDb().insert(runtimeSettings).values({ id: 1, ...value }).onConflictDoUpdate({ target: runtimeSettings.id, set: value });
}
export async function importSettingsBundle(settings: SettingsBundle): Promise<void> {
  await saveRuntimeSettings({
    pollIntervalSeconds: settings.pollIntervalSeconds, concurrency: settings.concurrency, retentionDays: settings.retentionDays,
    officialStatusIntervalSeconds: settings.officialStatusIntervalSeconds, url: settings.umamiUrl, websiteId: settings.umamiWebsiteId,
    apiKey: settings.umamiApiKey, trackerEnabled: settings.umamiTrackerEnabled, recorderEnabled: settings.umamiRecorderEnabled,
  });
}
