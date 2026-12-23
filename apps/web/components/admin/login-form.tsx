import Link from "next/link";
import type { HealthStatus } from "@check-cx/domain";
import { GithubIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FleetLatencyBand } from "@/components/status/fleet-band";
import type { FleetTick } from "@/components/status/readout";
import { Wordmark } from "@/components/status/wordmark";

const SKETCH: Array<[number | null, HealthStatus]> = [
  [150, "operational"],
  [260, "operational"],
  [420, "maintenance"],
  [640, "operational"],
  [980, "operational"],
  [1400, "operational"],
  [2100, "operational"],
  [2800, "maintenance"],
  [3600, "operational"],
  [4700, "operational"],
  [6900, "degraded"],
  [8400, "degraded"],
  [12000, "degraded"],
  [18000, "degraded"],
  [26000, "degraded"],
  [38000, "degraded"],
  [null, "failed"],
  [null, "error"],
];

const SKETCH_TICKS: FleetTick[] = SKETCH.map(([ms, status], index) => ({
  id: `sketch-${index}`,
  name: "示例",
  model: "sketch",
  group: "示例",
  status,
  latencyMs: ms,
  silent: ms == null,
}));

export function LoginForm({
  title,
  logoSrc,
  error,
}: {
  title: string;
  logoSrc: string | null;
  error?: string;
}) {
  return (
    <main className="grid min-h-svh md:grid-cols-[1.2fr_1fr]">
      <section className="login-ink flex h-[200px] flex-col justify-between gap-2 overflow-hidden px-4 py-3 md:h-auto md:min-h-svh md:gap-8 md:px-12 md:py-12">
        <Wordmark title={title} logoSrc={logoSrc} />
        <div className="hidden max-w-xl flex-1 flex-col justify-center gap-4 md:flex">
          <h1 className="login-display">每一次应答，都留下记录。</h1>
          <p className="text-base text-muted-foreground">管理连接、分组和通知。</p>
        </div>
        <FleetLatencyBand ticks={SKETCH_TICKS} decorative />
      </section>
      <section className="flex items-start justify-center bg-background px-4 py-8 md:items-center md:py-12">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="login-kicker text-muted-foreground">管理后台</p>
            <h1 className="text-[2rem] font-semibold tracking-tight">登录</h1>
            <p className="text-sm text-muted-foreground">请使用邮箱已获邀请的 GitHub 账号登录。</p>
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertTitle>登录没有开始</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <Button size="lg" className="login-submit w-full" asChild>
            <Link href="/admin/login/github" prefetch={false}>
              <HugeiconsIcon icon={GithubIcon} strokeWidth={2} data-icon="inline-start" />
              使用 GitHub 登录
            </Link>
          </Button>
          <Link
            href="/"
            className="text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            ← 返回状态面板
          </Link>
        </div>
      </section>
    </main>
  );
}
