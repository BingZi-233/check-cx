export const VISIT_PERIODS = ["7d", "30d", "90d", "180d"] as const;

export type VisitPeriod = (typeof VISIT_PERIODS)[number];

/** 面板按北京时间切日。Cloudflare 的 date 维度没有单独时区参数。 */
export const VISIT_OFFSET_MINUTES = 8 * 60;

/** 单次查询留出余量，避开 Cloudflare 约 93 天的宽度上限。 */
export const VISIT_CHUNK_DAYS = 90;

export const VISIT_RANK_LIMIT = 8;

export interface VisitDay {
  date: string;
  pageviews: number;
  visits: number;
}

export interface VisitRank {
  label: string;
  pageviews: number;
}

export interface VisitSlice {
  days: VisitDay[];
  paths: VisitRank[];
  referrers: VisitRank[];
  countries: VisitRank[];
  devices: VisitRank[];
  sampleInterval: number;
}

export interface VisitQueryLimits {
  maxDays: number;
  retainDays: number;
}

export const DEFAULT_VISIT_LIMITS: VisitQueryLimits = {
  maxDays: VISIT_CHUNK_DAYS,
  retainDays: 180,
};

export function parseVisitPeriod(value: string | undefined): VisitPeriod {
  if (value === "30d" || value === "90d" || value === "180d") return value;
  return "7d";
}

export function visitPeriodDays(period: VisitPeriod): number {
  if (period === "7d") return 7;
  if (period === "30d") return 30;
  if (period === "90d") return 90;
  return DEFAULT_VISIT_LIMITS.retainDays;
}

export function zonedISODate(now: Date, offsetMinutes = VISIT_OFFSET_MINUTES): string {
  return new Date(now.getTime() + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

export function addISODays(iso: string, days: number): string {
  const date = parseISODate(iso);
  if (!date || !Number.isFinite(days)) return iso;
  date.setUTCDate(date.getUTCDate() + Math.trunc(days));
  return date.toISOString().slice(0, 10);
}

export function splitInclusiveDates(
  start: string,
  end: string,
  maxDays: number,
): { start: string; end: string }[] {
  if (!parseISODate(start) || !parseISODate(end) || start > end) return [];
  const span = Math.max(1, Math.trunc(maxDays));
  const chunks: { start: string; end: string }[] = [];
  let cursor = start;
  for (let guard = 0; guard < 400 && cursor <= end; guard += 1) {
    const chunkEnd = addISODays(cursor, span - 1);
    const bounded = chunkEnd < end ? chunkEnd : end;
    chunks.push({ start: cursor, end: bounded });
    const next = addISODays(bounded, 1);
    if (next <= cursor) break;
    cursor = next;
  }
  return chunks;
}

export function clampVisitDays(days: number, limits: VisitQueryLimits): number {
  const retain = Math.max(1, Math.trunc(limits.retainDays));
  return Math.max(1, Math.min(Math.trunc(days), retain));
}

export function readVisitLimits(settings: unknown): VisitQueryLimits {
  const maxDays = daysFromSeconds(readNumber(record(settings).maxDuration));
  const retainDays = daysFromSeconds(readNumber(record(settings).notOlderThan));
  return {
    maxDays: maxDays ?? DEFAULT_VISIT_LIMITS.maxDays,
    retainDays: retainDays ?? DEFAULT_VISIT_LIMITS.retainDays,
  };
}

export function readGraphqlError(payload: unknown): string | null {
  const errors = record(payload).errors;
  if (!Array.isArray(errors) || errors.length === 0) return null;
  const messages = errors.map((item) => {
    const message = record(item).message;
    return typeof message === "string" && message.trim() ? message.trim() : "未知错误";
  });
  return messages.join("；");
}

export function isPublicVisitPath(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (path.startsWith("/admin") || path.startsWith("/api") || path.startsWith("/_next")) return false;
  return true;
}

export function readVisitSlice(account: unknown): VisitSlice {
  const source = record(account);
  const days: VisitDay[] = [];
  let sampleInterval = 1;
  for (const row of asList(source.days)) {
    const date = visitDayKey(record(record(row).dimensions).date);
    if (!date) continue;
    days.push({
      date,
      pageviews: readCount(record(row).count),
      visits: readCount(record(record(row).sum).visits),
    });
    sampleInterval = Math.max(sampleInterval, readSample(row));
  }
  return {
    days,
    paths: ranksFrom(source.paths, "requestPath", isPublicVisitPath),
    referrers: ranksFrom(source.referrers, "refererHost"),
    countries: ranksFrom(source.countries, "countryName"),
    devices: ranksFrom(source.devices, "deviceType"),
    sampleInterval,
  };
}

export function mergeVisitSlices(slices: VisitSlice[]): VisitSlice {
  return {
    days: mergeVisitDays(slices.flatMap((slice) => slice.days)),
    paths: topVisitRanks(slices.flatMap((slice) => slice.paths), VISIT_RANK_LIMIT),
    referrers: topVisitRanks(slices.flatMap((slice) => slice.referrers), VISIT_RANK_LIMIT),
    countries: topVisitRanks(slices.flatMap((slice) => slice.countries), VISIT_RANK_LIMIT),
    devices: topVisitRanks(slices.flatMap((slice) => slice.devices), 6),
    sampleInterval: slices.reduce((max, slice) => Math.max(max, slice.sampleInterval), 1),
  };
}

export function fillVisitDays(start: string, end: string, rows: VisitDay[]): VisitDay[] {
  if (!parseISODate(start) || !parseISODate(end) || start > end) return mergeVisitDays(rows);
  const byDate = new Map(mergeVisitDays(rows).map((row) => [row.date, row]));
  const filled: VisitDay[] = [];
  let cursor = start;
  for (let guard = 0; guard < 400 && cursor <= end; guard += 1) {
    filled.push(byDate.get(cursor) ?? { date: cursor, pageviews: 0, visits: 0 });
    const next = addISODays(cursor, 1);
    if (next <= cursor) break;
    cursor = next;
  }
  return filled;
}

export function chartVisitDays(days: VisitDay[], period: VisitPeriod): VisitDay[] {
  if (period === "7d" || period === "30d") return days;
  const buckets: VisitDay[] = [];
  for (let index = 0; index < days.length; index += 7) {
    const slice = days.slice(index, index + 7);
    const first = slice[0];
    if (!first) continue;
    buckets.push({
      date: first.date,
      pageviews: slice.reduce((sum, day) => sum + day.pageviews, 0),
      visits: slice.reduce((sum, day) => sum + day.visits, 0),
    });
  }
  return buckets;
}

function mergeVisitDays(rows: VisitDay[]): VisitDay[] {
  const totals = new Map<string, VisitDay>();
  for (const row of rows) {
    const date = visitDayKey(row.date);
    if (!date) continue;
    const current = totals.get(date) ?? { date, pageviews: 0, visits: 0 };
    current.pageviews += row.pageviews;
    current.visits += row.visits;
    totals.set(date, current);
  }
  return [...totals.values()].sort((left, right) => left.date.localeCompare(right.date));
}

function topVisitRanks(rows: VisitRank[], limit: number): VisitRank[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const label = row.label.trim();
    if (!label) continue;
    totals.set(label, (totals.get(label) ?? 0) + row.pageviews);
  }
  return [...totals.entries()]
    .map(([label, pageviews]) => ({ label, pageviews }))
    .sort((left, right) => right.pageviews - left.pageviews || left.label.localeCompare(right.label))
    .slice(0, limit);
}

function ranksFrom(value: unknown, dimension: string, accept?: (label: string) => boolean): VisitRank[] {
  const ranks: VisitRank[] = [];
  for (const row of asList(value)) {
    const label = text(record(record(row).dimensions)[dimension]);
    if (!label || (accept && !accept(label))) continue;
    ranks.push({ label, pageviews: readCount(record(row).count) });
  }
  return ranks;
}

function visitDayKey(value: unknown): string | null {
  const textValue = text(value);
  const match = textValue ? /^(\d{4}-\d{2}-\d{2})/.exec(textValue) : null;
  return match ? match[1] : null;
}

function readSample(row: unknown): number {
  const value = readNumber(record(record(row).avg).sampleInterval);
  return value != null && value > 0 ? value : 1;
}

function readCount(value: unknown): number {
  const number = readNumber(value);
  if (number == null || number < 0) return 0;
  return Math.round(number);
}

function daysFromSeconds(seconds: number | null): number | null {
  if (seconds == null || seconds <= 0) return null;
  return Math.max(1, Math.floor(seconds / 86_400) - 1);
}

function readNumber(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(number) ? number : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}
