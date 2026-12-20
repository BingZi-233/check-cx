import assert from "node:assert/strict";
import test from "node:test";
import { analyticsSiteForHost, analyticsSites, normalizeAnalyticsConfig, resolveAnalyticsConfig } from "./analytics-sites.ts";
import {
  addISODays,
  chartVisitDays,
  clampVisitDays,
  fillVisitDays,
  isPublicVisitPath,
  mergeVisitSlices,
  parseVisitPeriod,
  readGraphqlError,
  readVisitLimits,
  readVisitSlice,
  splitInclusiveDates,
  zonedISODate,
} from "./visits.ts";

test("visit period and Beijing date", () => {
  assert.equal(parseVisitPeriod(undefined), "7d");
  assert.equal(parseVisitPeriod("180d"), "180d");
  assert.equal(parseVisitPeriod("year"), "7d");
  assert.equal(zonedISODate(new Date("2026-12-13T15:59:59Z")), "2026-12-13");
  assert.equal(zonedISODate(new Date("2026-12-13T16:00:00Z")), "2026-12-14");
  assert.equal(addISODays("2026-12-14", -6), "2026-12-08");
});

test("date chunks stay inside the query width and cover the range", () => {
  assert.deepEqual(splitInclusiveDates("2026-01-01", "2026-01-10", 4), [
    { start: "2026-01-01", end: "2026-01-04" },
    { start: "2026-01-05", end: "2026-01-08" },
    { start: "2026-01-09", end: "2026-01-10" },
  ]);
  assert.deepEqual(splitInclusiveDates("2026-01-10", "2026-01-01", 7), []);
});

test("limits come from Cloudflare seconds and keep a one-day margin", () => {
  assert.deepEqual(readVisitLimits({ maxDuration: 8_035_200, notOlderThan: 15_897_600 }), {
    maxDays: 92,
    retainDays: 183,
  });
  assert.equal(clampVisitDays(180, { maxDays: 92, retainDays: 100 }), 100);
  assert.deepEqual(readVisitLimits(null), { maxDays: 90, retainDays: 180 });
});

test("rum groups become public pages, summed days, and a weekly chart", () => {
  const slice = readVisitSlice({
    days: [
      { count: 2, sum: { visits: 1 }, avg: { sampleInterval: 1 }, dimensions: { date: "2026-12-01 00:00:00" } },
      { count: 3.2, sum: { visits: 0 }, dimensions: { date: "2026-12-03" } },
    ],
    paths: [
      { count: 4, dimensions: { requestPath: "/" } },
      { count: 9, dimensions: { requestPath: "/admin/configs" } },
      { count: 1, dimensions: { requestPath: "/group/alpha" } },
    ],
    referrers: [{ count: 2, dimensions: { refererHost: "example.com" } }],
    countries: [{ count: 5, dimensions: { countryName: "CN" } }],
    devices: [{ count: 5, dimensions: { deviceType: "Desktop" } }],
  });
  assert.equal(slice.sampleInterval, 1);
  assert.deepEqual(slice.paths.map((row) => row.label), ["/", "/group/alpha"]);
  const merged = mergeVisitSlices([
    slice,
    readVisitSlice({
      days: [{ count: 1, sum: { visits: 1 }, avg: { sampleInterval: 10 }, dimensions: { date: "2026-12-01" } }],
      paths: [{ count: 2, dimensions: { requestPath: "/" } }],
    }),
  ]);
  assert.equal(merged.sampleInterval, 10);
  assert.equal(merged.days[0]?.pageviews, 3);
  assert.deepEqual(merged.paths[0], { label: "/", pageviews: 6 });
  const filled = fillVisitDays("2026-12-01", "2026-12-03", merged.days);
  assert.deepEqual(filled.map((day) => day.pageviews), [3, 0, 3]);
  assert.equal(chartVisitDays(filled, "7d"), filled);
  assert.equal(chartVisitDays(filled, "90d").length, 1);
  assert.equal(isPublicVisitPath("/api/live"), false);
});

test("beacon token follows the hostname Cloudflare will accept", () => {
  const sites = analyticsSites({
    host: "check-cx.org",
    siteTag: "primary",
    token: "primary-token",
    aliases: "check.linux.do|linuxdo|linuxdo-token",
  });
  assert.equal(analyticsSiteForHost("check.linux.do", sites)?.token, "linuxdo-token");
  assert.equal(analyticsSiteForHost("check-cx.org", sites)?.token, "primary-token");
  assert.equal(analyticsSiteForHost("www.check-cx.org:443", sites)?.siteTag, "primary");
  assert.equal(analyticsSiteForHost("localhost:3001", sites), null);
  assert.equal(analyticsSiteForHost("check.linux.do", sites)?.siteTag, "linuxdo");
});

test("analytics settings keep a saved value and otherwise take the environment", () => {
  const stored = normalizeAnalyticsConfig({
    apiToken: "saved-token",
    accountId: "account",
    siteTag: "site",
    beaconToken: "beacon",
    host: "Check-CX.org",
    aliases: " check.linux.do | tag | beacon ",
  });
  assert.equal(stored.host, "check-cx.org");
  assert.equal(stored.aliases, "check.linux.do|tag|beacon");
  const fromEnv = normalizeAnalyticsConfig({
    apiToken: "env-token",
    accountId: "env-account",
    siteTag: "env-site",
    beaconToken: "env-beacon",
    host: "",
    aliases: "bad;check.linux.do|tag|beacon",
  }, false);
  assert.equal(fromEnv.host, "check-cx.org");
  assert.equal(fromEnv.aliases, "check.linux.do|tag|beacon");
  assert.equal(resolveAnalyticsConfig(true, stored, fromEnv).apiToken, "saved-token");
  assert.equal(resolveAnalyticsConfig(false, stored, fromEnv).apiToken, "env-token");
  assert.throws(() => normalizeAnalyticsConfig({ ...stored, aliases: "not a host" }), /其他域名格式/);
});

test("graphql errors keep the message", () => {
  assert.equal(readGraphqlError({ data: { viewer: {} } }), null);
  assert.equal(readGraphqlError({ errors: [{ message: "bot 字段不存在" }] }), "bot 字段不存在");
});
