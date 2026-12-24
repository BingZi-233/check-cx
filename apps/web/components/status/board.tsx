import type { ReactNode } from "react";
import Link from "next/link";
import { parsePublicHttpUrl, type OfficialHealthStatus, type OfficialStatus } from "@check-cx/domain";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { LiveRefresh } from "@check-cx/board";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import { FleetLatencyBand } from "@/components/status/fleet-band";
import { LiveDot } from "@/components/status/live-dot";
import { AvailabilityMeter, LatencyMeter, StatusLegend, StatusMark } from "@/components/status/meters";
import { HomeGroupSection } from "@/components/status/home-group";
import { ModelTable } from "@/components/status/model-table";
import { PeriodSwitch } from "@/components/status/period-switch";
import {
  availabilityOf,
  availabilityTone,
  formatLatency,
  groupMetrics,
  formatClock,
  formatPct,
  groupKey,
  groupPath,
  groupLabel,
  connectionGroupLabel,
  latestCheckedAt,
  rowDomId,
  statusOf,
  summarize,
  tagList,
  ticksFromRows,
  UNGROUPED,
} from "@/components/status/readout";
import { SeismoStrip } from "@/components/status/seismo-strip";
import type { BoardGroup, BoardNotice, BoardRow, TrendPeriod } from "@/components/status/types";
import type { SiteBrand } from "@/lib/brand";
import { SiteFooter } from "@/components/status/site-footer";
import { Wordmark } from "@/components/status/wordmark";
import { cn } from "@/lib/utils";

export type { BoardGroup, BoardNotice, BoardRow, TrendPeriod };

const PROVIDER_NAME: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
};

const PROVIDER_ORDER = ["openai", "anthropic", "gemini"];

const OFFICIAL_LABEL: Record<OfficialHealthStatus, string> = {
  operational: "正常",
  degraded: "降级",
  down: "中断",
  unknown: "未知",
};

function providerName(key: string): string {
  return PROVIDER_NAME[key] ?? key;
}

function noticeTitle(level: string): string {
  if (level === "error") return "故障";
  if (level === "warning") return "注意";
  return "提示";
}

function TopBar({
  rows,
  period,
  pollIntervalSeconds,
  brand,
}: {
  rows: BoardRow[];
  period: TrendPeriod;
  pollIntervalSeconds: number;
  brand: SiteBrand;
}) {
  const latest = latestCheckedAt(rows);
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background">
      <div className="mx-auto flex min-h-14 w-full max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:gap-x-3">
        <Wordmark title={brand.title} logoSrc={brand.logoSrc} />
        <p className="inline-flex min-w-0 items-center gap-2 font-mono text-xs text-muted-foreground tabular-nums">
          <LiveDot />
          <span className="hidden truncate sm:inline">
            每 {pollIntervalSeconds} 秒检测
            {latest ? ` · 最近一次 ${formatClock(latest)}` : ""}
          </span>
        </p>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1 sm:gap-2">
          <PeriodSwitch period={period} />
        </div>
      </div>
    </header>
  );
}

function Frame({
  rows,
  period,
  pollIntervalSeconds,
  brand,
  children,
}: {
  rows: BoardRow[];
  period: TrendPeriod;
  pollIntervalSeconds: number;
  brand: SiteBrand;
  children: ReactNode;
}) {
  return (
    <LiveRefresh>
      <div className="flex min-h-svh flex-col">
        <TopBar rows={rows} period={period} pollIntervalSeconds={pollIntervalSeconds} brand={brand} />
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-5 wrap-anywhere sm:gap-8 sm:py-8">{children}</main>
        <SiteFooter text={brand.footerText} links={brand.footerLinks} className="mx-auto max-w-6xl" />
      </div>
    </LiveRefresh>
  );
}

function AnomalyDetail({ rows }: { rows: BoardRow[] }) {
  const { anomaly, paused } = summarize(rows);
  if (anomaly === 0 && paused === 0) return null;
  return (
    <p className="text-[0.9375rem] text-muted-foreground">
      {anomaly > 0 ? (
        <>
          异常 <span className="font-mono tabular-nums">{anomaly}</span> 个
        </>
      ) : null}
      {anomaly > 0 && paused > 0 ? <span aria-hidden className="mx-2.5">·</span> : null}
      {paused > 0 ? (
        <>
          暂停 <span className="font-mono tabular-nums">{paused}</span> 个
        </>
      ) : null}
    </p>
  );
}

function AnsweringTitle({ rows }: { rows: BoardRow[] }) {
  const summary = summarize(rows);
  if (summary.total === 0) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="hero-title">暂无检测中的模型</h1>
        <p className="max-w-prose text-muted-foreground">添加连接并启用模型后，这里将显示检测结果。</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <h1 className="hero-title">
        <span className="font-mono tracking-normal tabular-nums">{summary.total}</span>
        {" 个模型里，"}
        <span
          className={cn(
            "font-mono tracking-normal tabular-nums",
            summary.answering === 0 ? "text-status-failed" : "text-status-operational",
          )}
        >
          {summary.answering}
        </span>
        {" 个此刻在应答。"}
      </h1>
      <AnomalyDetail rows={rows} />
    </div>
  );
}

function Notices({ notices }: { notices: BoardNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {notices.map((notice) => (
        <Alert
          key={notice.id}
          variant={notice.level === "error" ? "destructive" : "default"}
          className={notice.level === "warning" ? "notice-warning" : undefined}
        >
          <AlertTitle>{noticeTitle(notice.level)}</AlertTitle>
          <AlertDescription>
            <div className="notice-copy">
              <Markdown remarkPlugins={[remarkGfm]}>{notice.message}</Markdown>
            </div>
          </AlertDescription>
        </Alert>
      ))}
    </div>
  );
}

function officialDot(status: OfficialHealthStatus): string {
  if (status === "operational") return "size-1.5 rounded-full bg-status-operational";
  if (status === "degraded") return "size-1.5 rounded-full bg-status-degraded";
  if (status === "down") return "size-1.5 bg-status-failed";
  return "size-1.5 rounded-full bg-transparent shadow-[inset_0_0_0_1.5px_var(--muted-foreground)]";
}

function OfficialRow({ official }: { official: Record<string, OfficialStatus> }) {
  const entries = Object.entries(official).sort((a, b) => {
    const ai = PROVIDER_ORDER.indexOf(a[0]);
    const bi = PROVIDER_ORDER.indexOf(b[0]);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
  if (entries.length === 0) return null;
  const alerts = entries.filter(([, value]) => value.status === "degraded" || value.status === "down");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="scale-label text-muted-foreground">上游</span>
        {entries.map(([provider, value]) => (
          <span key={provider} className="inline-flex items-center gap-1.5 text-sm">
            <span className={officialDot(value.status)} aria-hidden />
            <span>{providerName(provider)}</span>
            <span className="text-muted-foreground">{OFFICIAL_LABEL[value.status]}</span>
          </span>
        ))}
      </div>
      {alerts.map(([provider, value]) => (
        <Alert
          key={provider}
          variant={value.status === "down" ? "destructive" : "default"}
          className={value.status === "degraded" ? "notice-warning" : undefined}
        >
          <AlertTitle>{providerName(provider)} 官方状态</AlertTitle>
          <AlertDescription>{value.message || OFFICIAL_LABEL[value.status]}</AlertDescription>
        </Alert>
      ))}
    </div>
  );
}

function Tags({ tags }: { tags: string }) {
  const items = tagList(tags);
  if (items.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {items.map((tag) => (
        <Badge key={tag} variant="outline" className="h-auto min-h-[22px] max-w-full px-2 whitespace-normal text-[0.75rem]">
          {tag}
        </Badge>
      ))}
    </span>
  );
}

function ExternalSite({ url: raw, withHost = false }: { url?: string | null; withHost?: boolean }) {
  if (!raw) return null;
  let url: string;
  try {
    url = parsePublicHttpUrl(raw, "分组网站");
  } catch {
    return null;
  }
  if (withHost) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {new URL(url).host.replace(/^www\./, "")}
        <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} strokeWidth={2} />
      </a>
    );
  }
  return (
    <Button variant="ghost" size="icon-sm" asChild>
      <a href={url} target="_blank" rel="noreferrer" title={url}>
        <HugeiconsIcon icon={ArrowUpRight01Icon} strokeWidth={2} />
        <span className="sr-only">打开网站</span>
      </a>
    </Button>
  );
}

function HomeEmpty() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>添加连接</EmptyTitle>
        <EmptyDescription>
          <Link href="/admin">打开管理后台</Link>
          ，勾选模型后回到这里。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function GroupMetrics({ metrics, mode }: { metrics: ReturnType<typeof groupMetrics>; mode: "home" | "overview" | "detail" }) {
  const { total, answering, availability, latency, anomaly, latest } = metrics;
  const tone = availability == null ? null : availabilityTone(availability);
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-2 text-muted-foreground tabular-nums [&>span]:whitespace-nowrap",
      mode === "home" ? "text-xs" : "text-sm",
      mode === "overview" && "lg:grid lg:grid-cols-[6rem_6rem_9rem_9rem_6rem_9rem]",
    )}>
      {mode === "overview" && <span>模型 {total}</span>}
      {mode !== "detail" && <span>{answering}/{total} 应答</span>}
      <span>可用性 <strong className={cn(
        tone === "operational" && "text-status-operational",
        tone === "degraded" && "text-status-degraded",
        tone === "failed" && "text-status-failed",
      )}>{formatPct(availability)}</strong></span>
      <span title="组内各模型有效平均延迟的算术平均值">平均延迟 {formatLatency(latency)}</span>
      <span className={cn(anomaly > 0 && "text-status-failed")}>异常 {anomaly}</span>
      {mode !== "home" && <span title={latest ?? undefined}>最近检测 {latest ? formatClock(latest) : "—"}</span>}
    </div>
  );
}

function GroupSections({
  overview,
  rows,
  groups,
  period,
}: {
  rows: BoardRow[];
  groups: BoardGroup[];
  overview: boolean;
  period: TrendPeriod;
}) {
  const meta = new Map(groups.map((group) => [group.groupName, group]));
  const grouped = new Map<string, BoardRow[]>();
  for (const row of rows) {
    const key = groupKey(row.groupName);
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }
  if (overview) {
    for (const key of meta.keys()) if (!grouped.has(key)) grouped.set(key, []);
  }
  if (grouped.size === 0) return <HomeEmpty />;
  const sections = Array.from(grouped, ([key, list]) => ({ key, list, metrics: groupMetrics(list, period) }));
  if (overview) sections.sort((left, right) => (left.metrics.availability ?? 101) - (right.metrics.availability ?? 101));
  return (
    <div className={overview ? "divide-y rounded-lg border bg-card px-4" : "flex flex-col gap-6"}>
      {sections.map(({ key, list, metrics }) => {
        const info = meta.get(key);
        const label = groupLabel(key === UNGROUPED ? null : key);
        const title = (
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">
              <Link
                href={`${groupPath(key)}?trendPeriod=${period}`}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {label}
              </Link>
            </h2>
            <ExternalSite url={info?.websiteUrl} />
            {info ? <Tags tags={info.tags} /> : null}
          </div>
        );
        if (overview) {
          return (
            <section key={key} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                {title}
                <GroupMetrics metrics={metrics} mode="overview" />
              </div>
            </section>
          );
        }
        return (
          <section key={key}>
            <HomeGroupSection
              label={label}
              title={title}
              metrics={<GroupMetrics metrics={metrics} mode="home" />}
            >
              <Separator />
              <ModelTable rows={list} period={period} />
            </HomeGroupSection>
          </section>
        );
      })}
    </div>
  );
}

export function BoardHome({
  overview,
  rows,
  groups,
  notices,
  official,
  period,
  pollIntervalSeconds,
  brand,
}: {
  rows: BoardRow[];
  groups: BoardGroup[];
  overview: boolean;
  notices: BoardNotice[];
  official: Record<string, OfficialStatus>;
  period: TrendPeriod;
  pollIntervalSeconds: number;
  brand: SiteBrand;
}) {
  return (
    <Frame rows={rows} period={period} pollIntervalSeconds={pollIntervalSeconds} brand={brand}>
      <div className="flex flex-col">
        {overview ? <>
          <h1 className="hero-title">分组稳定性</h1>
          <p className="mt-3 text-sm text-muted-foreground">按近 {parseInt(period)} 天可用性从低到高排列，无数据的分组排在最后。可用性和平均延迟分别对组内有有效数据的模型等权取平均。</p>
        </> : <AnsweringTitle rows={rows} />}
        {brand.description ? <p className="mt-3 max-w-prose text-muted-foreground">{brand.description}</p> : null}
        {!overview && rows.length > 0 ? (
          <section aria-label="延迟分布" className="mt-10 flex flex-col items-start gap-3">
            <FleetLatencyBand ticks={ticksFromRows(rows)} />
            <StatusLegend rows={rows} />
          </section>
        ) : null}
      </div>
      <OfficialRow official={official} />
      <Notices notices={notices} />
      <GroupSections rows={rows} groups={groups} period={period} overview={overview} />
    </Frame>
  );
}

function GroupEmpty({ title }: { title: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>这个分组还没有模型</EmptyTitle>
        <EmptyDescription>
          <Link href="/admin">打开管理后台</Link>
          ，把连接放进「{title}」。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function RecordList({ rows, period }: { rows: BoardRow[]; period: TrendPeriod }) {
  return (
    <div className="flex flex-col">
      {rows.map((row) => {
        const status = statusOf(row);
        return (
          <article
            key={row.configId}
            id={rowDomId(row.configId)}
            tabIndex={-1}
            className="recorder-target grid scroll-mt-24 gap-4 border-b border-border py-5 md:grid-cols-[280px_minmax(0,1fr)] md:items-center"
          >
            <div className="flex min-w-0 flex-col gap-2">
              <StatusMark status={status} />
              <div className="min-w-0">
                <div className="text-base font-semibold">{connectionGroupLabel(row.subgroup, row.groupName)} / {row.model}</div>
                <div className="font-mono text-xs break-all text-muted-foreground">{row.type}</div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="inline-flex items-center gap-2"><span className="scale-label text-muted-foreground">可用性</span><AvailabilityMeter value={availabilityOf(row, period)} /></span>
                <LatencyMeter ms={row.latest?.latencyMs ?? null} status={status} />
              </div>
            </div>
            <SeismoStrip timeline={row.timeline ?? []} />
          </article>
        );
      })}
    </div>
  );
}

export function GroupBoard({
  title,
  rows,
  tags,
  websiteUrl,
  notices,
  official,
  period,
  pollIntervalSeconds,
  brand,
}: {
  title: string;
  rows: BoardRow[];
  tags: string;
  websiteUrl?: string | null;
  notices: BoardNotice[];
  official: Record<string, OfficialStatus>;
  period: TrendPeriod;
  pollIntervalSeconds: number;
  brand: SiteBrand;
}) {
  const summary = groupMetrics(rows, period);
  const hasMeta = Boolean(websiteUrl) || tagList(tags).length > 0;
  return (
    <Frame rows={rows} period={period} pollIntervalSeconds={pollIntervalSeconds} brand={brand}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="hero-title break-words">{title}</h1>
          {summary.total > 0 ? (
            <p>
              <span className="font-mono tabular-nums">{summary.total}</span>
              {" 个模型里，"}
              <span
                className={cn(
                  "font-mono tabular-nums",
                  summary.answering === 0 ? "text-status-failed" : "text-status-operational",
                )}
              >
                {summary.answering}
              </span>
              {" 个此刻在应答。"}
            </p>
          ) : (
            <p className="text-muted-foreground">这个分组还没有模型。</p>
          )}
        </div>
        {hasMeta ? (
          <div className="flex flex-wrap items-center gap-2">
            <ExternalSite url={websiteUrl} withHost />
            <Tags tags={tags} />
          </div>
        ) : null}
        <GroupMetrics metrics={summary} mode="detail" />
      </div>
      <OfficialRow official={official} />
      <Notices notices={notices} />
      {rows.length === 0 ? <GroupEmpty title={title} /> : <RecordList rows={rows} period={period} />}
    </Frame>
  );
}
