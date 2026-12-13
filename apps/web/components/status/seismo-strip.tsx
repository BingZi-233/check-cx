import { type HealthStatus, type TimelinePoint } from "@check-cx/domain";
import {
  clip,
  DEGRADED_RATIO,
  formatLatency,
  formatStamp,
  isFailureStatus,
  latencyRatio,
  STATUS_LABEL,
  STATUS_SURFACE,
} from "@/components/status/readout";
import { cn } from "@/lib/utils";

const SLOTS = 60;

function percent(ratio: number): string {
  return `${(Math.round(ratio * 10000) / 100).toFixed(2)}%`;
}

function pointTitle(point: TimelinePoint, status: HealthStatus): string {
  const message = point.message ? clip(point.message, 80) : "";
  return [formatStamp(point.checkedAt), STATUS_LABEL[status], formatLatency(point.latencyMs), message]
    .filter(Boolean)
    .join(" · ");
}

function PenTip({ at }: { at: "bar" | "baseline" }) {
  return (
    <span
      aria-hidden
      className="absolute left-1/2 z-10 border-x-[3px] border-t-[5px] border-x-transparent border-t-foreground"
      style={
        at === "bar"
          ? { top: "-6px", transform: "translateX(-50%)" }
          : { top: "100%", transform: "translate(-50%, -100%)" }
      }
    />
  );
}

function AxisLabel({ ratio, children, pin }: { ratio?: number; children: string; pin?: "top" }) {
  return (
    <span
      className="axis-label absolute left-0 whitespace-nowrap text-muted-foreground"
      style={
        pin === "top"
          ? { top: 0 }
          : { bottom: percent(ratio ?? 0), transform: "translateY(50%)" }
      }
    >
      {children}
    </span>
  );
}

export function SeismoStrip({ timeline }: { timeline: TimelinePoint[] }) {
  const points = timeline.slice(0, SLOTS).reverse();
  const newest = points[points.length - 1];
  const oldest = points[0];
  const pad = SLOTS - points.length;
  const slots: Array<TimelinePoint | null> = [...Array.from({ length: pad }, () => null), ...points];
  const showMessage = Boolean(newest && newest.message && isFailureStatus(newest.status));

  if (points.length === 0) {
    return <p className="text-xs text-muted-foreground">暂无检测记录，等待首次检测。</p>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        className="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)]"
        role="img"
        aria-label={`最近 ${points.length} 次检查，最新${STATUS_LABEL[newest.status]} ${formatLatency(newest.latencyMs)}`.trim()}
      >
        <div>
          <div className="relative h-16 md:h-24">
            <AxisLabel pin="top">45s</AxisLabel>
            <AxisLabel ratio={DEGRADED_RATIO}>6s</AxisLabel>
            <AxisLabel ratio={latencyRatio(1000)}>1s</AxisLabel>
          </div>
          <div className="h-4" />
        </div>
        <div className="min-w-0">
          <div className="relative h-16 overflow-visible border-y border-foreground md:h-24">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 z-[1] border-t border-dashed border-pen-red"
              style={{ top: percent(1 - DEGRADED_RATIO) }}
            />
            <div className="grid h-full gap-px sm:gap-0.5" style={{ gridTemplateColumns: "repeat(60, minmax(0, 1fr))" }}>
              {slots.map((point, index) => {
                const newestBar = point != null && index === slots.length - 1;
                if (!point) {
                  return (
                    <span key={`empty-${index}`} className="flex h-full justify-center">
                      <span className="seismo-slot" />
                    </span>
                  );
                }
                const failed = point.latencyMs == null || isFailureStatus(point.status);
                if (failed) {
                  return (
                    <span key={`${point.checkedAt}-${index}`} title={pointTitle(point, point.status)} className="relative block h-full">
                      <span className="absolute inset-x-0 top-full h-4 bg-status-failed" />
                      {newestBar ? <PenTip at="baseline" /> : null}
                    </span>
                  );
                }
                return (
                  <span key={`${point.checkedAt}-${index}`} title={pointTitle(point, point.status)} className="flex h-full items-end">
                    <span
                      className={cn("relative block w-full rounded-t-full", STATUS_SURFACE[point.status])}
                      style={{ height: percent(Math.max(latencyRatio(point.latencyMs ?? 0), 0.04)) }}
                    >
                      {newestBar ? <PenTip at="bar" /> : null}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
          <div className="h-4" />
        </div>
      </div>
      <div className="flex items-baseline justify-between gap-3 font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
        <span>{formatStamp(oldest.checkedAt)}</span>
        <span>现在 {formatStamp(newest.checkedAt)}</span>
      </div>
      {showMessage && newest?.message ? (
        <p className="line-clamp-2 border-l-[3px] border-status-failed pl-2 text-sm" title={newest.message}>
          {newest.message}
        </p>
      ) : null}
    </div>
  );
}
