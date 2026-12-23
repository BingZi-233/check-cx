import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAnalyticsConfig, umamiConfigured, umamiRecorderReady, umamiTrackerReady } from "./analytics-sites.ts";
import {
  addISODays,
  chartVisitDays,
  fillVisitDays,
  isPublicVisitPath,
  parseVisitPeriod,
  readUmamiError,
  readUmamiMetrics,
  readUmamiPageviews,
  readUmamiStats,
  umamiRange,
  zonedISODate,
} from "./visits.ts";

test("visit period and Beijing date", () => {
  assert.equal(parseVisitPeriod(undefined), "7d");
  assert.equal(parseVisitPeriod("180d"), "180d");
  assert.equal(parseVisitPeriod("year"), "7d");
  assert.equal(zonedISODate(new Date("2026-12-13T15:59:59Z")), "2026-12-13");
  assert.equal(zonedISODate(new Date("2026-12-13T16:00:00Z")), "2026-12-14");
  assert.equal(addISODays("2026-12-14", -6), "2026-12-08");
  const range = umamiRange("7d", new Date("2026-12-13T16:00:00Z"));
  assert.equal(range.start, "2026-12-08");
  assert.equal(range.end, "2026-12-14");
  assert.equal(range.startAt, Date.parse("2026-12-08T00:00:00.000+08:00"));
  assert.equal(range.endAt, Date.parse("2026-12-14T23:59:59.999+08:00"));
});

test("umami stats, pages, and ranks stay on public paths", () => {
  assert.deepEqual(readUmamiStats({ pageviews: 12, visits: { value: 4 } }), { pageviews: 12, visits: 4 });
  assert.deepEqual(
    readUmamiPageviews({
      pageviews: [
        { x: "2026-12-01 00:00:00", y: 2 },
        { x: "2026-12-03", y: 3 },
      ],
      sessions: [{ x: "2026-12-01", y: 1 }],
    }),
    [
      { date: "2026-12-01", pageviews: 2, visits: 1 },
      { date: "2026-12-03", pageviews: 3, visits: 0 },
    ],
  );
  assert.deepEqual(
    readUmamiMetrics(
      [
        { x: "/", y: 4 },
        { x: "/admin/configs", y: 9 },
        { x: "/group/alpha", y: 1 },
      ],
      isPublicVisitPath,
    ).map((row) => row.label),
    ["/", "/group/alpha"],
  );
  const filled = fillVisitDays("2026-12-01", "2026-12-03", [
    { date: "2026-12-01", pageviews: 3, visits: 1 },
    { date: "2026-12-03", pageviews: 3, visits: 0 },
  ]);
  assert.deepEqual(filled.map((day) => day.pageviews), [3, 0, 3]);
  assert.equal(chartVisitDays(filled, "7d"), filled);
  assert.equal(chartVisitDays(filled, "90d").length, 1);
  assert.equal(isPublicVisitPath("/api/live"), false);
  assert.equal(readUmamiError({ error: { message: "Unauthorized" } }), "Unauthorized");
});

test("umami settings normalize the saved address and website id", () => {
  const stored = normalizeAnalyticsConfig({
    url: "https://analyze.bingzi.online/",
    websiteId: "AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA",
    apiKey: "saved-key",
    trackerEnabled: true,
    recorderEnabled: true,
  });
  assert.equal(stored.url, "https://analyze.bingzi.online");
  assert.equal(stored.websiteId, "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
  const empty = normalizeAnalyticsConfig({
    url: "",
    websiteId: "",
    apiKey: "",
    trackerEnabled: true,
    recorderEnabled: false,
  });
  assert.equal(empty.url, "https://analyze.bingzi.online");
  assert.equal(umamiTrackerReady(stored), true);
  assert.equal(umamiRecorderReady(stored), true);
  assert.equal(umamiRecorderReady({ ...stored, trackerEnabled: false }), false);
  assert.equal(umamiTrackerReady({ ...stored, trackerEnabled: false }), false);
  assert.equal(umamiConfigured(empty), false);
  assert.throws(() => normalizeAnalyticsConfig({ ...stored, url: "ftp://example.com" }), /Umami 地址无效/);
  assert.throws(() => normalizeAnalyticsConfig({ ...stored, websiteId: "nope" }), /网站 ID 无效/);
});
