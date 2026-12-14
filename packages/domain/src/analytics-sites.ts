export interface AnalyticsBeaconSite {
  host: string;
  siteTag: string;
  token: string;
}

export interface AnalyticsConfig {
  apiToken: string;
  accountId: string;
  siteTag: string;
  beaconToken: string;
  host: string;
  aliases: string;
}

const LIMITS = {
  apiToken: 500,
  accountId: 64,
  siteTag: 128,
  beaconToken: 200,
  aliases: 4000,
} as const;

const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function analyticsSites(input: {
  host: string;
  siteTag: string;
  token: string;
  aliases?: string;
}): AnalyticsBeaconSite[] {
  const sites = parseAnalyticsAliases(input.aliases);
  const host = input.host.trim().toLowerCase();
  const siteTag = input.siteTag.trim();
  if (HOST.test(host) && siteTag) {
    sites.unshift({ host, siteTag, token: input.token.trim() });
  }
  return sites;
}

export function analyticsSiteForHost(hostHeader: string, sites: readonly AnalyticsBeaconSite[]): AnalyticsBeaconSite | null {
  const hostname = hostnameOf(hostHeader);
  if (!hostname) return null;
  const matches = sites.filter((site) => hostname === site.host || hostname.endsWith(site.host));
  matches.sort((left, right) => right.host.length - left.host.length);
  return matches[0] ?? null;
}

export function normalizeAnalyticsConfig(input: AnalyticsConfig, strict = true): AnalyticsConfig {
  return {
    apiToken: bounded(input.apiToken, LIMITS.apiToken, "只读令牌"),
    accountId: bounded(input.accountId, LIMITS.accountId, "账号 ID"),
    siteTag: bounded(input.siteTag, LIMITS.siteTag, "站点编号"),
    beaconToken: bounded(input.beaconToken, LIMITS.beaconToken, "信标 token"),
    host: normalizeHost(input.host),
    aliases: normalizeAnalyticsAliases(input.aliases, strict),
  };
}

export function resolveAnalyticsConfig(seeded: boolean, stored: AnalyticsConfig, fromEnv: AnalyticsConfig): AnalyticsConfig {
  return seeded ? stored : fromEnv;
}

function parseAnalyticsAliases(value: string | undefined): AnalyticsBeaconSite[] {
  const normalized = normalizeAnalyticsAliases(value ?? "", false);
  if (!normalized) return [];
  return normalized.split(";").map((entry) => {
    const [host, siteTag, token] = entry.split("|");
    return { host, siteTag, token };
  });
}

function normalizeAnalyticsAliases(value: string, strict: boolean): string {
  const sites: AnalyticsBeaconSite[] = [];
  for (const entry of value.split(/[;\n]+/)) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const parts = trimmed.split("|");
    if (parts.length !== 3) {
      if (strict) throw new Error("其他域名格式应为 主机名|站点编号|信标 token");
      continue;
    }
    const host = parts[0]?.trim().toLowerCase() ?? "";
    const siteTag = parts[1]?.trim() ?? "";
    const token = parts[2]?.trim() ?? "";
    if (!HOST.test(host) || !siteTag || !token || siteTag.length > LIMITS.siteTag || token.length > LIMITS.beaconToken) {
      if (strict) throw new Error(`其他域名无效：${host || "空主机名"}`);
      continue;
    }
    sites.push({ host, siteTag, token });
  }
  const joined = sites.map((site) => `${site.host}|${site.siteTag}|${site.token}`).join(";");
  return bounded(joined, LIMITS.aliases, "其他域名");
}

function normalizeHost(value: string): string {
  const host = value.trim().toLowerCase() || "check-cx.org";
  if (!HOST.test(host)) throw new Error("统计主机名无效");
  return host;
}

function bounded(value: string, max: number, label: string): string {
  const text = value.trim();
  if (text.length > max) throw new Error(`${label}过长`);
  return text;
}

function hostnameOf(hostHeader: string): string {
  const first = hostHeader.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!first) return "";
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end > 1 ? first.slice(1, end) : "";
  }
  return first.replace(/:\d+$/, "");
}
