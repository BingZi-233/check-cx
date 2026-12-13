# Check CX 架构

面板、检查器和管理后台在同一个仓库里，按包单向依赖。数据库是一个普通 PostgreSQL，不再经过 Supabase。

```
packages/domain            规则：状态、可用性、权限
packages/db                Drizzle 仓库
packages/migrate           数据库迁移
packages/checker           一次模型检查（AI SDK、挑战、ping）
packages/official-status   OpenAI / Anthropic 官方状态
packages/auth              GitHub 登录与邀请校验
packages/status-api        GET /api/v1/status
packages/board             公开面板
packages/admin             管理后台
apps/web                   Next.js 路由
apps/worker                调度进程
```

依赖方向：`domain` 不依赖其他包；`checker` 和 `official-status` 不访问数据库；`board` 与 `admin` 互不引用；`worker` 不引用 Next。页面请求不触发检测。迁移在 `packages/migrate`，web 和 worker 启动前单独执行。

读路径只查 `check_snapshots`。worker 每轮批量写入 `check_history` / `check_challenges`（按月分区），再更新快照里的最新状态、最近 60 次、统计和可用性。首页不带全部时间线，分组页再取本组时间线。

请求模板在 `check_request_templates`。用在哪条连接的哪个模型上，记在 `check_configs.template_id`。`check_models` 只保留类型和模型名，由连接勾选时写入。

默认间隔 270 秒，并发 30，保留 30 天。上一轮没结束就跳过下一次。
