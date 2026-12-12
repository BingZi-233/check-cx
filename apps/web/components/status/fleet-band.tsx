"use client";

import type { CSSProperties } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DEGRADED_RATIO,
  formatLatency,
  type FleetTick,
  latencyRatio,
  latencySummary,
  rowDomId,
  STATUS_LABEL,
  STATUS_SURFACE,
} from "@/components/status/readout";
import { cn } from "@/lib/utils";

export type { FleetTick };

const BUCKETS = 100;
const STACK_STEP = 14;

const SCALE = [
  { ms: 100, label: "100ms", align: "start", minor: false, tight: false },
  { ms: 300, label: "300ms", align: "center", minor: true, tight: false },
  { ms: 1000, label: "1s", align: "center", minor: false, tight: false },
  { ms: 3000, label: "3s", align: "center", minor: true, tight: false },
  { ms: 6000, label: "6s", align: "center", minor: false, tight: false },
  { ms: 10000, label: "10s", align: "center", minor: true, tight: false },
  { ms: 30000, label: "30s", align: "center", minor: false, tight: true },
  { ms: 45000, label: "45s", align: "end", minor: false, tight: false },
] as const;

const MINORS = SCALE.slice(0, -1).map((mark, index) => Math.sqrt(mark.ms * SCALE[index + 1].ms));

interface PlacedTick {
  tick: FleetTick;
  ratio: number;
  stack: number;
  heightPct: number;
  delay: number;
}

function percent(ratio: number): string {
  return `${(Math.round(ratio * 10000) / 100).toFixed(2)}%`;
}

function hash(id: string): number {
  let value = 0;
  for (let index = 0; index < id.length; index += 1) value = (value * 33 + id.charCodeAt(index)) >>> 0;
  return value;
}

function placeTicks(ticks: FleetTick[]) {
  const silent: FleetTick[] = [];
  const buckets = new Map<number, FleetTick[]>();
  for (const tick of ticks) {
    if (tick.silent || tick.latencyMs == null) {
      silent.push(tick);
      continue;
    }
    const ratio = latencyRatio(tick.latencyMs);
    const bucket = Math.min(BUCKETS - 1, Math.max(0, Math.round(ratio * (BUCKETS - 1))));
    const list = buckets.get(bucket) ?? [];
    list.push(tick);
    buckets.set(bucket, list);
  }
  const placed: PlacedTick[] = [];
  for (const list of buckets.values()) {
    list.forEach((tick, stack) => {
      const ratio = latencyRatio(tick.latencyMs ?? 0);
      placed.push({
        tick,
        ratio,
        stack,
        heightPct: 55 + (hash(tick.id) % 16),
        delay: Math.round(ratio * 680),
      });
    });
  }
  placed.sort((a, b) => a.ratio - b.ratio || a.stack - b.stack);
  return { silent, placed };
}

function tickText(tick: FleetTick): string {
  return `${tick.name}，${tick.model}，${formatLatency(tick.latencyMs)}，${STATUS_LABEL[tick.status]}，${tick.group}`;
}

function TickTip({ tick }: { tick: FleetTick }) {
  return (
    <span className="flex flex-col items-start gap-0.5">
      <span>{tick.name}</span>
      <span className="font-mono">{tick.model}</span>
      <span className="font-mono">
        {formatLatency(tick.latencyMs)} · {STATUS_LABEL[tick.status]}
      </span>
      <span>{tick.group}</span>
    </span>
  );
}

function PenDot({ status }: { status: FleetTick["status"] }) {
  return (
    <span
      aria-hidden
      className={cn("absolute -top-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full", STATUS_SURFACE[status])}
    />
  );
}

function ScaleTick({ item, decorative }: { item: PlacedTick; decorative: boolean }) {
  const style: CSSProperties = {
    left: item.ratio >= 0.985 ? "calc(100% - 3px)" : percent(item.ratio),
    bottom: `${item.stack * STACK_STEP}px`,
    height: `${item.heightPct}%`,
    animationDelay: `${item.delay}ms`,
  };
  const className = cn("fleet-tick absolute z-[3] w-[3px] rounded-full", STATUS_SURFACE[item.tick.status]);
  if (decorative) {
    return (
      <span className={className} style={style}>
        <PenDot status={item.tick.status} />
      </span>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={`#${rowDomId(item.tick.id)}`}
          className={cn(className, "focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
          style={style}
        >
          <PenDot status={item.tick.status} />
          <span className="sr-only">{tickText(item.tick)}</span>
        </a>
      </TooltipTrigger>
      <TooltipContent side="top">
        <TickTip tick={item.tick} />
      </TooltipContent>
    </Tooltip>
  );
}

function SilentPip({ tick, decorative }: { tick: FleetTick; decorative: boolean }) {
  const mark = <span data-status={tick.status} className="status-mark" aria-hidden />;
  if (decorative) return <span className="inline-flex size-5 items-center justify-center">{mark}</span>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={`#${rowDomId(tick.id)}`}
          className="inline-flex size-5 items-center justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {mark}
          <span className="sr-only">{tickText(tick)}</span>
        </a>
      </TooltipTrigger>
      <TooltipContent side="left">
        <TickTip tick={tick} />
      </TooltipContent>
    </Tooltip>
  );
}

function Guide({ ratio, className }: { ratio: number; className: string }) {
  return <span aria-hidden className={cn("pointer-events-none absolute top-0 bottom-0 w-px", className)} style={{ left: percent(ratio) }} />;
}

export function FleetLatencyBand({ ticks, decorative = false }: { ticks: FleetTick[]; decorative?: boolean }) {
  const { silent, placed } = placeTicks(ticks);
  const readout = latencySummary(ticks.filter((tick) => !tick.silent).map((tick) => tick.latencyMs));
  return (
    <div
      className={cn("@container fleet-band flex w-full flex-col gap-1", decorative && "pointer-events-none")}
      data-loop={decorative ? "" : undefined}
      aria-hidden={decorative || undefined}
    >
      <div className="flex">
        <div className="relative h-5 min-w-0 flex-1">
          <span
            className="axis-label pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap text-foreground"
            style={{ left: `min(${percent(DEGRADED_RATIO)}, calc(100% - 8.5rem))` }}
          >
            偏慢 6s
          </span>
          <span className="axis-label pointer-events-none absolute top-0 right-0 whitespace-nowrap text-foreground">超时 45s</span>
        </div>
        <div className="flex h-5 w-[10%] min-w-[4.75rem] shrink-0 items-end justify-center">
          <span className="axis-label whitespace-nowrap text-foreground">无应答</span>
        </div>
      </div>
      <div className="flex items-stretch">
        <div className="fleet-plot relative min-w-0 flex-1 overflow-hidden border-y border-foreground bg-card">
          <div className="fleet-grid pointer-events-none absolute inset-0" />
          <div className="fleet-slow pointer-events-none absolute inset-y-0" style={{ left: percent(DEGRADED_RATIO), right: 0 }} />
          {MINORS.map((ms) => (
            <Guide key={ms} ratio={latencyRatio(ms)} className="fleet-minor" />
          ))}
          {SCALE.filter((mark) => mark.ms !== 6000 && mark.ms !== 45000).map((mark) => (
            <Guide key={mark.label} ratio={latencyRatio(mark.ms)} className="fleet-major" />
          ))}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 z-[2] border-l border-dashed border-pen-red"
            style={{ left: percent(DEGRADED_RATIO) }}
          />
          {placed.map((item) => (
            <ScaleTick key={item.tick.id} item={item} decorative={decorative} />
          ))}
        </div>
        <div className="fleet-void fleet-plot relative w-[10%] min-w-[4.75rem] shrink-0 border-y border-l border-foreground">
          <ul className="m-0 flex h-full list-none flex-col flex-wrap content-start items-center gap-2 overflow-y-auto px-1 py-2">
            {silent.map((tick) => (
              <li key={tick.id}>
                <SilentPip tick={tick} decorative={decorative} />
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex">
        <div className="relative h-5 min-w-0 flex-1">
          {SCALE.map((mark) => (
            <span
              key={mark.label}
              className={cn(
                "axis-label absolute top-0 whitespace-nowrap text-muted-foreground",
                mark.minor && "hidden sm:inline",
                mark.tight && "hidden @min-[48rem]:inline",
                mark.align === "start" && "left-0",
                mark.align === "end" && "right-0",
                mark.align === "center" && "-translate-x-1/2",
              )}
              style={mark.align === "center" ? { left: percent(latencyRatio(mark.ms)) } : undefined}
            >
              {mark.label}
            </span>
          ))}
        </div>
        <div className="w-[10%] min-w-[4.75rem] shrink-0" />
      </div>
      {readout ? <p className="fleet-readout text-right font-mono text-[0.6875rem] text-muted-foreground tabular-nums">{readout}</p> : null}
    </div>
  );
}
