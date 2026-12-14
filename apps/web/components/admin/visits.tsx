import type { VisitPeriod } from "@check-cx/domain";
import { VisitPeriodSwitch } from "@/components/admin/visit-period";
import type { VisitReport } from "@/lib/cloudflare-analytics";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const headClass = "h-8 px-3 font-mono text-[0.6875rem] font-normal tracking-[0.08em] text-muted-foreground uppercase";
const cellClass = "px-3 py-2 text-[0.8125rem]";
const monoClass = "px-3 py-2 text-right font-mono text-[0.75rem] tabular-nums";

const countFormat = new Intl.NumberFormat("zh-CN");
const regionNames = new Intl.DisplayNames(["zh-CN"], { type: "region" });

export function VisitPanel({ period, report }: { period: VisitPeriod; report: VisitReport }) {
  if (report.status === "unconfigured") {
    return (
      <Empty className="min-h-64 border border-dashed border-border bg-card">
        <EmptyHeader>
          <EmptyTitle>还没有接上 Cloudflare</EmptyTitle>
          <EmptyDescription>
            后台读数需要 {report.missing.join("、")}。
            信标令牌是网页片段里的 token，site tag 是分析页地址里的站点编号，两者不一样。
            {report.beacon ? "" : " 公开页面还要设置 CLOUDFLARE_WEB_ANALYTICS_TOKEN。"}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <VisitPeriodSwitch period={period} />
      {report.status === "error" ? (
        <Alert variant="destructive">
          <AlertTitle>没有读到统计</AlertTitle>
          <AlertDescription>{report.message}</AlertDescription>
        </Alert>
      ) : (
        <VisitReady report={report} />
      )}
    </div>
  );
}

function VisitReady({ report }: { report: Extract<VisitReport, { status: "ready" }> }) {
  const max = Math.max(1, ...report.chart.map((day) => day.pageviews));
  return (
    <>
      {report.beacon ? null : (
        <Alert>
          <AlertTitle>公开页面还没有信标</AlertTitle>
          <AlertDescription>设置 CLOUDFLARE_WEB_ANALYTICS_TOKEN 之后，新的访问才会记入。</AlertDescription>
        </Alert>
      )}
      {report.sampled ? (
        <Alert>
          <AlertTitle>这组数字是抽样估计</AlertTitle>
          <AlertDescription>Cloudflare 只完整保留大约 7 天，更早的浏览会按抽样汇总。</AlertDescription>
        </Alert>
      ) : null}
      {report.clamped ? (
        <Alert>
          <AlertTitle>范围已缩短</AlertTitle>
          <AlertDescription>Cloudflare 当前只能查到 {report.start} – {report.end}。</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Metric label="浏览量" value={report.pageviews} hint="页面被打开的次数" />
        <Metric label="站外进入" value={report.visits} hint="从其他网站点进来的浏览" />
      </div>
      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-3">
          <CardTitle>浏览量</CardTitle>
          <CardDescription>{report.period === "7d" || report.period === "30d" ? "按天" : "按周"}</CardDescription>
        </CardHeader>
        <CardContent className="px-3 py-4">
          <div className="flex h-36 items-end gap-px" role="img" aria-label={`浏览量 ${countFormat.format(report.pageviews)}`}>
            {report.chart.map((day) => (
              <div key={day.date} className="flex h-full min-w-px flex-1 items-end" title={`${day.date} ${countFormat.format(day.pageviews)}`}>
                <div
                  className="w-full bg-foreground/80"
                  style={{ height: day.pageviews === 0 ? 0 : `${Math.max((day.pageviews / max) * 100, 2)}%` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[0.6875rem] text-muted-foreground">
            <span>{report.chart[0]?.date ?? report.start}</span>
            <span>{report.chart.at(-1)?.date ?? report.end}</span>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-3 xl:grid-cols-2">
        <RankCard title="页面" empty="这段时间没有公开页面浏览" rows={report.paths.map((row) => ({ label: pageLabel(row.label), pageviews: row.pageviews }))} />
        <RankCard title="来源" empty="没有站外来源" rows={report.referrers} />
        <RankCard title="地区" empty="没有地区记录" rows={report.countries.map((row) => ({ label: regionLabel(row.label), pageviews: row.pageviews }))} />
        <RankCard title="设备" empty="没有设备记录" rows={report.devices.map((row) => ({ label: deviceLabel(row.label), pageviews: row.pageviews }))} />
      </div>
    </>
  );
}

function Metric({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <Card className="gap-1 py-4">
      <CardHeader className="gap-1">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="font-mono text-2xl tabular-nums">{countFormat.format(value)}</CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{hint}</CardContent>
    </Card>
  );
}

function RankCard({ title, empty, rows }: { title: string; empty: string; rows: { label: string; pageviews: number }[] }) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-3">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      {rows.length === 0 ? (
        <CardContent className="px-3 py-6 text-sm text-muted-foreground">{empty}</CardContent>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className={headClass}>{title}</TableHead>
              <TableHead className={`${headClass} text-right`}>浏览</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.label}>
                <TableCell className={`${cellClass} max-w-64 truncate`} title={row.label}>{row.label}</TableCell>
                <TableCell className={monoClass}>{countFormat.format(row.pageviews)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

function pageLabel(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function regionLabel(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code)) return code || "未知";
  try {
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

function deviceLabel(value: string): string {
  const key = value.toLowerCase();
  if (key === "desktop") return "桌面";
  if (key === "mobile") return "手机";
  if (key === "tablet") return "平板";
  return value || "未知";
}
