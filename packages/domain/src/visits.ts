export const VISIT_PERIODS = ["7d", "30d", "90d", "180d"] as const;
export type VisitPeriod = (typeof VISIT_PERIODS)[number];
export const VISIT_OFFSET_MINUTES = 8 * 60;
export const VISIT_TIMEZONE = "Asia/Shanghai";
export const VISIT_RANK_LIMIT = 8;
export interface VisitDay { date: string; pageviews: number; visits: number; }
export interface VisitRank { label: string; pageviews: number; }
export interface VisitSlice { days: VisitDay[]; paths: VisitRank[]; referrers: VisitRank[]; countries: VisitRank[]; devices: VisitRank[]; sampleInterval: number; }
export interface VisitQueryLimits { maxDays: number; retainDays: number; }
export const DEFAULT_VISIT_LIMITS: VisitQueryLimits = { maxDays: 180, retainDays: 180 };
export function parseVisitPeriod(value: string | undefined): VisitPeriod {
  return value === "30d" || value === "90d" || value === "180d" ? value : "7d";
}
export function visitPeriodDays(period: VisitPeriod): number {
  return period === "7d" ? 7 : period === "30d" ? 30 : period === "90d" ? 90 : DEFAULT_VISIT_LIMITS.retainDays;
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
export function isPublicVisitPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/admin") && !path.startsWith("/api") && !path.startsWith("/_next");
}
export function umamiRange(period: VisitPeriod, now = new Date()): { start: string; end: string; startAt: number; endAt: number } {
  const days = visitPeriodDays(period);
  const end = zonedISODate(now);
  const start = addISODays(end, -(days - 1));
  return { start, end, startAt: zonedDayBound(start, false), endAt: zonedDayBound(end, true) };
}
export function readUmamiStats(payload: unknown): { pageviews: number; visits: number } {
  const source = record(payload);
  return { pageviews: readMetric(source.pageviews), visits: readMetric(source.visits) };
}
export function readUmamiPageviews(payload: unknown): VisitDay[] {
  const source = record(payload);
  const visits = new Map<string, number>();
  for (const row of asList(source.sessions)) {
    const date = visitDayKey(record(row).x);
    if (date) visits.set(date, readCount(record(row).y));
  }
  const days: VisitDay[] = [];
  for (const row of asList(source.pageviews)) {
    const date = visitDayKey(record(row).x);
    if (!date) continue;
    days.push({ date, pageviews: readCount(record(row).y), visits: visits.get(date) ?? 0 });
  }
  return days;
}
export function readUmamiMetrics(payload: unknown, accept?: (label: string) => boolean): VisitRank[] {
  const ranks: VisitRank[] = [];
  for (const row of asList(payload)) {
    const label = text(record(row).x);
    if (!label || (accept && !accept(label))) continue;
    ranks.push({ label, pageviews: readCount(record(row).y) });
  }
  return ranks.slice(0, VISIT_RANK_LIMIT);
}
export function readUmamiError(payload: unknown): string | null {
  return text(record(record(payload).error).message) || null;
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
    buckets.push({ date: first.date, pageviews: slice.reduce((sum, day) => sum + day.pageviews, 0), visits: slice.reduce((sum, day) => sum + day.visits, 0) });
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
function zonedDayBound(iso: string, end: boolean): number {
  const value = Date.parse(end ? `${iso}T23:59:59.999+08:00` : `${iso}T00:00:00.000+08:00`);
  return Number.isFinite(value) ? value : 0;
}
function visitDayKey(value: unknown): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text(value));
  return match ? match[1] : null;
}
function readMetric(value: unknown): number {
  return value && typeof value === "object" && "value" in value ? readCount((value as { value: unknown }).value) : readCount(value);
}
function readCount(value: unknown): number {
  const number = readNumber(value);
  return number == null || number < 0 ? 0 : Math.round(number);
}
function readNumber(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(number) ? number : null;
}
function text(value: unknown): string { return typeof value === "string" ? value.trim() : ""; }
function asList(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function record(value: unknown): Record<string, unknown> { return value && typeof value === "object" ? value as Record<string, unknown> : {}; }
function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}
