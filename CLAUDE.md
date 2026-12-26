# CLAUDE.md

Check CX 是 AI 模型 API 健康监控。公开面板和管理后台在 `apps/web`，检查在 `apps/worker`，数据在普通 PostgreSQL。

## 常用命令

- `pnpm install`
- `pnpm db:migrate`：按当前 schema 建表。`dev`、`start`、`worker` 会先执行它
- `pnpm dev`：面板
- `pnpm worker`：检查进程
- `pnpm lint`
- `pnpm test`
- `pnpm build`
- `docker compose pull && docker compose up -d`

## 环境

本地把 `.env.example` 复制为 `.env.local`，至少设置 `DATABASE_URL`。生产还需要 `BETTER_AUTH_SECRET`、`BETTER_AUTH_URL` 和 GitHub OAuth。

密钥只放在 `check_connections.api_key`，不要写进前端环境变量。

## 代码

- 包边界见 `docs/ARCHITECTURE.md`。`packages/domain` 放规则，`packages/db` 放数据访问，`packages/migrate` 放建表。
- 页面请求不能调用模型。
- 改完至少跑 `pnpm lint` 和 `pnpm test`。动到路由或服务端时再跑 `pnpm build`。
