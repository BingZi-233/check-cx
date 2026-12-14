export interface AnalyticsBeaconSite {
  host: string;
  siteTag: string;
  token: string;
}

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

function parseAnalyticsAliases(value: string | undefined): AnalyticsBeaconSite[] {
  if (!value?.trim()) return [];
  const sites: AnalyticsBeaconSite[] = [];
  for (const entry of value.split(";")) {
    const [hostRaw, siteTagRaw, tokenRaw] = entry.split("|");
    const host = hostRaw?.trim().toLowerCase() ?? "";
    const siteTag = siteTagRaw?.trim() ?? "";
    const token = tokenRaw?.trim() ?? "";
    if (!HOST.test(host) || !siteTag || !token) continue;
    sites.push({ host, siteTag, token });
  }
  return sites;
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
