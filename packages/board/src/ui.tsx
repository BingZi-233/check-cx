import type { ReactNode } from "react";
import type { AvailabilityStat, HealthStatus, IntelligenceStat, OfficialStatus, TimelinePoint } from "@check-cx/domain";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export const UNGROUPED = "__ungrouped__";

export interface BoardRow {
  configId: string;
  name: string;
  type: string;
  model: string;
  groupName: string | null;
  endpoint: string;
  isMaintenance: boolean;
  latest: TimelinePoint | null;
  statistics: { successRate: number; avgLatencyMs: number | null };
  availability: AvailabilityStat[];
  intelligence: IntelligenceStat | null;
  timeline?: TimelinePoint[];
}

export interface BoardGroup {
  groupName: string;
  websiteUrl?: string | null;
  tags: string;
}

export interface BoardNotice {
  id: string;
  message: string;
  level: string;
}

const DOT: Record<HealthStatus, string> = {
  operational: "bg-emerald-500",
  degraded: "bg-amber-500",
  failed: "bg-red-500",
  validation_failed: "bg-orange-500",
  maintenance: "bg-sky-500",
  error: "bg-rose-700",
};

export function statusOf(row: BoardRow): HealthStatus {
  if (row.isMaintenance) return "maintenance";
  return row.latest?.status ?? "error";
}

export function groupKey(name: string | null): string {
  return name && name.trim() ? name : UNGROUPED;
}

export function groupLabel(name: string | null): string {
  return name && name.trim() ? name : "未分组";
}

function pct(row: BoardRow, period: string): string {
  const stat = row.availability.find((item) => item.period === period);
  if (!stat || stat.availabilityPct === null) return "—";
  return `${stat.availabilityPct.toFixed(2)}%`;
}

export function Shell({
  title,
  period,
  children,
}: {
  title: string;
  period: "7d" | "15d" | "30d";
  children: ReactNode;
}) {
  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 text-zinc-900 dark:text-zinc-100">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <a href="/" className="text-sm text-zinc-500">Check CX</a>
          <h1 className="text-2xl font-semibold">{title}</h1>
        </div>
        <nav className="flex gap-2 text-sm">
          {(["7d", "15d", "30d"] as const).map((item) => (
            <a
              key={item}
              href={`?trendPeriod=${item}`}
              className={`rounded-full px-3 py-1 ${item === period ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "bg-zinc-100 dark:bg-zinc-800"}`}
            >
              {item}
            </a>
          ))}
        </nav>
      </header>
      {children}
    </main>
  );
}

export function Notices({ notices }: { notices: BoardNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <div className="mb-4 space-y-2">
      {notices.map((notice) => (
        <div key={notice.id} className="rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-sm dark:bg-amber-950/40">
          <Markdown remarkPlugins={[remarkGfm]}>{notice.message}</Markdown>
        </div>
      ))}
    </div>
  );
}

export function OfficialBanners({ official }: { official: Record<string, OfficialStatus> }) {
  const items = Object.entries(official).filter(([, value]) => value.status === "degraded" || value.status === "down");
  if (items.length === 0) return null;
  return (
    <div className="mb-4 space-y-2">
      {items.map(([provider, value]) => (
        <p key={provider} className="rounded-lg border px-3 py-2 text-sm">
          {provider} 官方状态：{value.message}
        </p>
      ))}
    </div>
  );
}

export function ProviderTable({
  rows,
  period,
  withTimeline = false,
}: {
  rows: BoardRow[];
  period: "7d" | "15d" | "30d";
  withTimeline?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
          <tr>
            <th className="px-3 py-2 font-medium">状态</th>
            <th className="px-3 py-2 font-medium">名称</th>
            <th className="px-3 py-2 font-medium">模型</th>
            <th className="px-3 py-2 font-medium">可用性</th>
            <th className="px-3 py-2 font-medium">智力分</th>
            <th className="px-3 py-2 font-medium">延迟</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const status = statusOf(row);
            return (
              <tr key={row.configId} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-3 py-2">
                  <span className={`inline-block h-2.5 w-2.5 rounded-full ${DOT[status]}`} title={status} />
                </td>
                <td className="px-3 py-2">
                  <div className="font-medium">{row.name}</div>
                  <div className="text-xs text-zinc-500">{row.type}</div>
                </td>
                <td className="px-3 py-2">{row.model}</td>
                <td className="px-3 py-2">{pct(row, period)}</td>
                <td className="px-3 py-2">{row.intelligence?.totalScore ?? "—"}</td>
                <td className="px-3 py-2">
                  {row.latest?.latencyMs ?? "—"}
                  {withTimeline && row.timeline ? <Timeline points={row.timeline} maintenance={row.isMaintenance} /> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Timeline({ points, maintenance }: { points: TimelinePoint[]; maintenance: boolean }) {
  const shown = [...points].reverse().slice(-60);
  return (
    <div className="mt-2 flex gap-0.5">
      {shown.map((point) => (
        <span
          key={point.checkedAt}
          title={`${point.checkedAt} ${maintenance ? "maintenance" : point.status}`}
          className={`h-3 w-1.5 rounded-sm ${DOT[maintenance ? "maintenance" : point.status]}`}
        />
      ))}
    </div>
  );
}

export function Tags({ tags }: { tags: string }) {
  const items = tags.split(",").map((tag) => tag.trim()).filter(Boolean);
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((tag) => (
        <span key={tag} className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800">{tag}</span>
      ))}
    </div>
  );
}
