# Check CX 运维

## 运行

- Node.js 22 与 pnpm 10
- PostgreSQL 17

本地：

```bash
cp .env.example .env.local
# 把 DATABASE_URL 指到本机 Postgres 后：
pnpm install
pnpm dev          # 先 pnpm db:migrate，再起面板 http://localhost:3000
pnpm worker       # 先 pnpm db:migrate，再起检查进程
```

Docker：

```bash
cp .env.example .env
docker compose up -d --build
```

面板在 `http://localhost:3000`，管理后台在 `/admin`。没有单独的模型页：模型在连接里勾选，请求模板也在那里按模型选择。`migrate` 服务在 Postgres 健康后执行 `packages/migrate/src/sql/0001_init.sql`，成功结束后 web 和 worker 才启动。`pnpm dev`、`pnpm start`、`pnpm worker` 也会先跑 `pnpm db:migrate`。

## 环境变量

| 变量 | 必需 | 说明 |
|---|---|---|
| `DATABASE_URL` | 是 | Postgres 连接串 |
| `BETTER_AUTH_SECRET` | 生产必需 | 会话签名，至少 32 字符 |
| `BETTER_AUTH_URL` | 生产必需 | 面板对外地址，如 `https://status.example.com` |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | 登录后台时必需 | GitHub OAuth。回调为 `{BETTER_AUTH_URL}/api/auth/callback/github` |
| `CHECK_POLL_INTERVAL_SECONDS` | 否 | 首次默认 270，之后以数据库设置为准 |
| `CHECK_CONCURRENCY` | 否 | 首次默认 30 |
| `HISTORY_RETENTION_DAYS` | 否 | 首次默认 30 |
| `OFFICIAL_STATUS_CHECK_INTERVAL_SECONDS` | 否 | 首次默认 300 |

邀请用户写在 `admin_users`。成员必须有 `group_name`，管理员可以为空。GitHub 账号邮箱必须与邀请邮箱一致。

## 从旧库迁入

旧库仍是 Supabase 使用的 Postgres 时：

```bash
SOURCE_DATABASE_URL=postgres://... DATABASE_URL=postgres://... pnpm migrate:supabase
```

脚本保持配置、历史和挑战的主键，不迁移 Supabase Auth 的用户 id。用户下次用 GitHub 登录时按邮箱重新绑定。

## 对外接口

`GET /api/v1/status?group=&model=` 的字段与迁移前一致。数据来自快照，并用快照版本生成 ETag。
