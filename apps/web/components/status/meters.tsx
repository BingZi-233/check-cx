import type { HealthStatus, IntelligenceStat } from "@check-cx/domain";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  availabilityTone,
  countStatuses,
  DEGRADED_RATIO,
  formatLatency,
  formatPct,
  formatScore,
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

const BANDS = ["d1PassRate", "d2PassRate", "d3PassRate", "d4PassRate", "d5PassRate"] as const;

function passFraction(rate: number): number {
  return rate > 1 ? rate / 100 : rate;
}

function passTone(rate: number | null): string {
  if (rate == null) return "bg-border";
  const fraction = passFraction(rate);
  if (fraction >= 0.8) return STATUS_SURFACE.operational;
  if (fraction >= 0.5) return STATUS_SURFACE.degraded;
  return STATUS_SURFACE.failed;
}

function passLabel(rate: number | null): string {
  if (rate == null) return "—";
  return `${Math.round(passFraction(rate) * 100)}%`;
}

export function IntelligenceMeter({ stat }: { stat: IntelligenceStat | null }) {
  if (!stat) {
    return <span className="font-mono text-[0.8125rem] text-muted-foreground tabular-nums"><span className="sr-only">暂无数据</span><span aria-hidden>—</span></span>;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="inline-flex min-h-7 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-inherit">
          <span className="flex h-4 items-end gap-0.5" aria-hidden>
            {BANDS.map((key) => (
              <span key={key} className={cn("h-4 w-[3px]", passTone(stat[key]))} />
            ))}
          </span>
          <span className="font-mono text-[0.8125rem] tabular-nums">{formatScore(stat.totalScore)}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start">
        <span className="flex flex-col gap-0.5 font-mono tabular-nums">
          {BANDS.map((key, index) => (
            <span key={key}>
              D{index + 1} {passLabel(stat[key])}
            </span>
          ))}
        </span>
      </TooltipContent>
    </Tooltip>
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
