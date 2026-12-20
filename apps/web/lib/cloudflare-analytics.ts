import { cache } from "react";
import { getRuntimeSettings, type RuntimeSettings } from "@check-cx/db";
import {
  addISODays,
  analyticsSiteForHost,
  analyticsSites,
  chartVisitDays,
  clampVisitDays,
  DEFAULT_VISIT_LIMITS,
  fillVisitDays,
  mergeVisitSlices,
  readGraphqlError,
  readVisitLimits,
  readVisitSlice,
  splitInclusiveDates,
  visitPeriodDays,
  VISIT_CHUNK_DAYS,
  zonedISODate,
  type AnalyticsBeaconSite,
  type VisitDay,
  type VisitPeriod,
  type VisitRank,
  type VisitSlice,
} from "@check-cx/domain";

const ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";

const LIMITS_QUERY = `
  query VisitLimits($accountTag: String!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        settings {
          rumPageloadEventsAdaptiveGroups {
            notOlderThan
            maxDuration
          }
        }
      }
    }
  }
`;

const CHUNK_FIELDS = `
  days: rumPageloadEventsAdaptiveGroups(
    limit: 100
    filter: { siteTag: $siteTag, date_geq: $start, date_leq: $end, bot: 0 }
    orderBy: [date_ASC]
  ) {
    count
    avg { sampleInterval }
    sum { visits }
    dimensions { date }
  }
  paths: rumPageloadEventsAdaptiveGroups(
    limit: 20
    filter: { siteTag: $siteTag, date_geq: $start, date_leq: $end, bot: 0 }
    orderBy: [count_DESC]
  ) {
    count
    dimensions { requestPath }
  }
  referrers: rumPageloadEventsAdaptiveGroups(
    limit: 12
    filter: { siteTag: $siteTag, date_geq: $start, date_leq: $end, bot: 0, refererHost_neq: "" }
    orderBy: [count_DESC]
  ) {
    count
    dimensions { refererHost }
  }
  countries: rumPageloadEventsAdaptiveGroups(
    limit: 8
    filter: { siteTag: $siteTag, date_geq: $start, date_leq: $end, bot: 0 }
    orderBy: [count_DESC]
  ) {
    count
    dimensions { countryName }
  }
  devices: rumPageloadEventsAdaptiveGroups(
    limit: 6
    filter: { siteTag: $siteTag, date_geq: $start, date_leq: $end, bot: 0 }
    orderBy: [count_DESC]
  ) {
    count
    dimensions { deviceType }
  }
`;

const CHUNK_QUERY = `
  query VisitChunk($accountTag: String!, $siteTag: String!, $start: Date!, $end: Date!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        ${CHUNK_FIELDS}
      }
    }
  }
`;

const CHUNK_QUERY_WITH_BOTS = CHUNK_QUERY.replaceAll(", bot: 0", "");

export interface VisitReportReady {
  status: "ready";
  period: VisitPeriod;
  start: string;
  end: string;
  clamped: boolean;
  sampled: boolean;
  beacon: boolean;
  pageviews: number;
  visits: number;
  chart: VisitDay[];
  paths: VisitRank[];
  referrers: VisitRank[];
  countries: VisitRank[];
  devices: VisitRank[];
}

export type VisitReport =
  | VisitReportReady
  | { status: "unconfigured"; missing: string[]; beacon: boolean }
  | { status: "error"; message: string; beacon: boolean };

const readAnalyticsSettings = cache(() => getRuntimeSettings());

export async function beaconTokenForRequest(hostHeader: string): Promise<string> {
  const settings = await readAnalyticsSettings();
  return analyticsSiteForHost(hostHeader, sitesFrom(settings))?.token ?? "";
}

export async function loadVisitReport(period: VisitPeriod, now = new Date()): Promise<VisitReport> {
  const settings = await readAnalyticsSettings();
  const sites = sitesFrom(settings);
  const beacon = sites.some((site) => site.token.length > 0);
  const config = readConfig(settings, sites);
  if (config.missing.length > 0) return { status: "unconfigured", missing: config.missing, beacon };
  try {
    const limits = await loadLimits(config);
    const requested = visitPeriodDays(period);
    const days = clampVisitDays(requested, limits);
    const end = zonedISODate(now);
    const start = addISODays(end, -(days - 1));
    const chunks = splitInclusiveDates(start, end, Math.min(VISIT_CHUNK_DAYS, limits.maxDays));
    const slices = await Promise.all(
      config.siteTags.flatMap((siteTag) => chunks.map((chunk) => loadChunk(config, siteTag, chunk))),
    );
    const merged = mergeVisitSlices(slices);
    const filled = fillVisitDays(start, end, merged.days);
    return {
      status: "ready",
      period,
      start,
      end,
      clamped: days < requested,
      sampled: merged.sampleInterval > 1,
      beacon,
      pageviews: filled.reduce((sum, day) => sum + day.pageviews, 0),
      visits: filled.reduce((sum, day) => sum + day.visits, 0),
      chart: chartVisitDays(filled, period),
      paths: merged.paths,
      referrers: merged.referrers,
      countries: merged.countries,
      devices: merged.devices,
    };
  } catch (error) {
    const message = error instanceof Error && error.message.trim() ? error.message : "读取 Cloudflare 统计失败";
    return { status: "error", message, beacon };
  }
}

function sitesFrom(settings: RuntimeSettings): AnalyticsBeaconSite[] {
  return analyticsSites({
    host: settings.host,
    siteTag: settings.siteTag,
    token: settings.beaconToken,
    aliases: settings.aliases,
  });
}

function readConfig(settings: RuntimeSettings, sites: AnalyticsBeaconSite[]): { token: string; accountId: string; siteTags: string[]; missing: string[] } {
  const siteTags = [...new Set(sites.map((site) => site.siteTag).filter(Boolean))];
  const missing = [
    settings.apiToken ? "" : "只读令牌",
    settings.accountId ? "" : "账号 ID",
    siteTags.length > 0 ? "" : "站点编号",
  ].filter(Boolean);
  return { token: settings.apiToken, accountId: settings.accountId, siteTags, missing };
}

async function loadLimits(config: { token: string; accountId: string }): Promise<typeof DEFAULT_VISIT_LIMITS> {
  try {
    const payload = await graphql(config.token, LIMITS_QUERY, { accountTag: config.accountId });
    if (readGraphqlError(payload)) return DEFAULT_VISIT_LIMITS;
    const settings = record(record(accountOf(payload)).settings).rumPageloadEventsAdaptiveGroups;
    return readVisitLimits(settings);
  } catch {
    return DEFAULT_VISIT_LIMITS;
  }
}

async function loadChunk(
  config: { token: string; accountId: string },
  siteTag: string,
  chunk: { start: string; end: string },
): Promise<VisitSlice> {
  const variables = {
    accountTag: config.accountId,
    siteTag,
    start: chunk.start,
    end: chunk.end,
  };
  let payload = await graphql(config.token, CHUNK_QUERY, variables);
  let message = readGraphqlError(payload);
  if (message && /bot/i.test(message)) {
    payload = await graphql(config.token, CHUNK_QUERY_WITH_BOTS, variables);
    message = readGraphqlError(payload);
  }
  if (message) throw new Error(message);
  const account = accountOf(payload);
  if (!account) throw new Error("Cloudflare 没有返回这个账号的统计");
  return readVisitSlice(account);
}

async function graphql(token: string, query: string, variables: Record<string, string>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
    });
  } catch {
    throw new Error("无法连接 Cloudflare");
  }
  if (!response.ok) throw new Error(`Cloudflare 返回 ${response.status}`);
  return response.json() as Promise<unknown>;
}

function accountOf(payload: unknown): Record<string, unknown> | null {
  const accounts = record(record(record(payload).data).viewer).accounts;
  const account = Array.isArray(accounts) ? accounts[0] : null;
  return account && typeof account === "object" ? (account as Record<string, unknown>) : null;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
