import type { HealthStatus } from "@check-cx/domain";
import {
  availabilityTone,
  countStatuses,
  DEGRADED_RATIO,
  formatLatency,
  formatPct,
  latencyRatio,
  STATUS_LABEL,
  STATUS_ORDER,
  STATUS_SURFACE,
} from "@/components/status/readout";
import type { BoardRow } from "@/components/status/types";
import { cn } from "@/lib/utils";

export function StatusMark({ status }: { status: HealthStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span data-status={status} className="status-mark" aria-hidden />
      <span>{STATUS_LABEL[status]}</span>
    </span>
  );
}

export function StatusLegend({ rows }: { rows: BoardRow[] }) {
  const counts = countStatuses(rows);
  const shown = STATUS_ORDER.filter((status) => (counts.get(status) ?? 0) > 0);
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2">
      {shown.map((status) => (
        <li key={status} className="inline-flex items-center gap-2 text-sm">
          <StatusMark status={status} />
          <span className="font-mono text-[0.8125rem] text-muted-foreground tabular-nums">{counts.get(status)}</span>
        </li>
      ))}
    </ul>
  );
}

export function AvailabilityMeter({ value }: { value: number | null }) {
  if (value == null) {
    return <span className="font-mono text-[0.8125rem] text-muted-foreground tabular-nums"><span className="sr-only">暂无数据</span><span aria-hidden>—</span></span>;
  }
  const tone = availabilityTone(value);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative h-1 w-10 lg:w-14 bg-border" aria-hidden>
        <span
          className={cn("absolute inset-y-0 left-0", STATUS_SURFACE[tone])}
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </span>
      <span className="font-mono text-[0.8125rem] tabular-nums">{formatPct(value)}</span>
    </span>
  );
}

export function LatencyMeter({ ms, status }: { ms: number | null; status: HealthStatus }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-mono text-[0.8125rem] tabular-nums">{formatLatency(ms)}</span>
      <span className="relative h-3 w-24" aria-hidden>
        <span className="latency-axis absolute inset-x-0 top-1/2 h-px" />
        <span className="absolute inset-y-0 w-px bg-pen-red" style={{ left: `${(DEGRADED_RATIO * 100).toFixed(2)}%` }} />
        {ms != null ? (
          <span
            className={cn("absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full", STATUS_SURFACE[status])}
            style={{ left: `${(latencyRatio(ms) * 100).toFixed(2)}%` }}
          />
        ) : null}
      </span>
    </span>
  );
}
