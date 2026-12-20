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
  normalizeAnalyticsConfig,
  resolveAnalyticsConfig,
  type AnalyticsConfig,
} from "@check-cx/domain";
import { getDb } from "./client.ts";
import { runtimeSettings } from "./schema.ts";

export interface RuntimeSettings extends AnalyticsConfig {
  pollIntervalSeconds: number;
  concurrency: number;
  retentionDays: number;
  officialStatusIntervalSeconds: number;
  cloudflareSeeded: boolean;
}

const emptyAnalytics = (): AnalyticsConfig => ({ apiToken: "", accountId: "", siteTag: "", beaconToken: "", host: "", aliases: "" });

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
    ...analyticsFromEnv(),
    cloudflareSeeded: false,
  };
}

function analyticsFromEnv(): AnalyticsConfig {
  try {
    return normalizeAnalyticsConfig({
      apiToken: process.env.CLOUDFLARE_API_TOKEN ?? "",
      accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? "",
      siteTag: process.env.CLOUDFLARE_WEB_ANALYTICS_SITE_TAG ?? "",
      beaconToken: process.env.CLOUDFLARE_WEB_ANALYTICS_TOKEN ?? "",
      host: process.env.CLOUDFLARE_WEB_ANALYTICS_HOST ?? "",
      aliases: process.env.CLOUDFLARE_WEB_ANALYTICS_ALIASES ?? "",
    }, false);
  } catch {
    return normalizeAnalyticsConfig(emptyAnalytics(), false);
  }
}

export async function getRuntimeSettings(): Promise<RuntimeSettings> {
  const rows = await getDb().select().from(runtimeSettings).where(eq(runtimeSettings.id, 1)).limit(1);
  const row = rows[0];
  if (!row) return fromEnv();
  const analytics = resolveAnalyticsConfig(row.cloudflareSeeded, {
    apiToken: row.cloudflareApiToken,
    accountId: row.cloudflareAccountId,
    siteTag: row.cloudflareSiteTag,
    beaconToken: row.cloudflareBeaconToken,
    host: row.cloudflareHost,
    aliases: row.cloudflareAliases,
  }, analyticsFromEnv());
  return {
    ...runtimeValues(row),
    ...analytics,
    cloudflareSeeded: row.cloudflareSeeded,
  };
}

export async function saveRuntimeSettings(next: RuntimeSettings): Promise<void> {
  const analytics = normalizeAnalyticsConfig(next);
  const value = {
    ...runtimeValues(next),
    cloudflareApiToken: analytics.apiToken,
    cloudflareAccountId: analytics.accountId,
    cloudflareSiteTag: analytics.siteTag,
    cloudflareBeaconToken: analytics.beaconToken,
    cloudflareHost: analytics.host,
    cloudflareAliases: analytics.aliases,
    cloudflareSeeded: true,
    updatedAt: new Date(),
  };
  await getDb()
    .insert(runtimeSettings)
    .values({ id: 1, ...value })
    .onConflictDoUpdate({ target: runtimeSettings.id, set: value });
}
