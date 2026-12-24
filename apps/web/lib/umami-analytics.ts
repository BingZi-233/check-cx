import { cache } from "react";
import { getRuntimeSettings, type RuntimeSettings } from "@check-cx/db";
import {
  chartVisitDays,
  fillVisitDays,
  isPublicVisitPath,
  readUmamiError,
  readUmamiMetrics,
  readUmamiPageviews,
  readUmamiStats,
  umamiConfigured,
  umamiRange,
  umamiRecorderReady,
  umamiTrackerReady,
  VISIT_TIMEZONE,
  type VisitPeriod,
  type VisitRank,
} from "@check-cx/domain";

export interface VisitReportReady {
  status: "ready";
  period: VisitPeriod;
  start: string;
  end: string;
  tracker: boolean;
  pageviews: number;
  visits: number;
  chart: { date: string; pageviews: number; visits: number }[];
  paths: VisitRank[];
  referrers: VisitRank[];
  countries: VisitRank[];
  devices: VisitRank[];
}

export type VisitReport =
  | VisitReportReady
  | { status: "unconfigured"; missing: string[]; tracker: boolean }
  | { status: "error"; message: string; tracker: boolean };

const readAnalyticsSettings = cache(() => getRuntimeSettings());

export async function umamiTracker(): Promise<{ url: string; websiteId: string; tracker: boolean; recorder: boolean } | null> {
  const settings = await readAnalyticsSettings();
  const tracker = umamiTrackerReady(settings);
  if (!tracker) return null;
  return {
    url: settings.url,
    websiteId: settings.websiteId,
    tracker,
    recorder: umamiRecorderReady(settings),
  };
}

export async function loadVisitReport(period: VisitPeriod, now = new Date()): Promise<VisitReport> {
  const settings = await readAnalyticsSettings();
  const tracker = umamiTrackerReady(settings);
  const missing = missingSettings(settings);
  if (missing.length > 0) return { status: "unconfigured", missing, tracker };
  try {
    const range = umamiRange(period, now);
    const query = new URLSearchParams({
      startAt: String(range.startAt),
      endAt: String(range.endAt),
      timezone: VISIT_TIMEZONE,
    });
    const [stats, series, paths, referrers, countries, devices] = await Promise.all([
      umamiGet(settings, `/stats?${query}`),
      umamiGet(settings, `/pageviews?${query}&unit=day`),
      umamiGet(settings, `/metrics?${query}&type=path&limit=20`),
      umamiGet(settings, `/metrics?${query}&type=referrer&limit=12`),
      umamiGet(settings, `/metrics?${query}&type=country&limit=8`),
      umamiGet(settings, `/metrics?${query}&type=device&limit=6`),
    ]);
    const totals = readUmamiStats(stats);
    const filled = fillVisitDays(range.start, range.end, readUmamiPageviews(series));
    return {
      status: "ready",
      period,
      start: range.start,
      end: range.end,
      tracker,
      pageviews: totals.pageviews,
      visits: totals.visits,
      chart: chartVisitDays(filled, period),
      paths: readUmamiMetrics(paths, isPublicVisitPath),
      referrers: readUmamiMetrics(referrers),
      countries: readUmamiMetrics(countries),
      devices: readUmamiMetrics(devices),
    };
  } catch (error) {
    const message = error instanceof Error && error.message.trim() ? error.message : "读取 Umami 统计失败";
    return { status: "error", message, tracker };
  }
}

function missingSettings(settings: RuntimeSettings): string[] {
  return [
    settings.url ? "" : "Umami 地址",
    settings.websiteId ? "" : "网站 ID",
    settings.apiKey ? "" : "API 密钥",
  ].filter(Boolean);
}

async function umamiGet(settings: RuntimeSettings, path: string): Promise<unknown> {
  if (!umamiConfigured(settings)) throw new Error("还没有接上 Umami");
  const signal = AbortSignal.timeout(10_000);
  let response: Response;
  let payload: unknown;
  try {
    response = await fetch(`${settings.url}/api/websites/${settings.websiteId}${path}`, {
      headers: { authorization: `Bearer ${settings.apiKey}` },
      cache: "no-store",
      signal,
    });
    payload = await response.json().catch(() => null);
    signal.throwIfAborted();
  } catch {
    throw new Error("无法连接 Umami");
  }
  const message = readUmamiError(payload);
  if (!response.ok) throw new Error(message || `Umami 返回 ${response.status}`);
  if (message) throw new Error(message);
  return payload;
}
