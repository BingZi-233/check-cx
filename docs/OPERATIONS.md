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
docker compose pull
docker compose up -d
```

从当前源码构建时，改用 `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`。

面板在 `http://localhost:3000`，管理后台在 `/admin`。没有单独的模型页：模型在连接里勾选，请求模板也在那里按模型选择。`migrate` 服务在 Postgres 健康后执行 `packages/migrate/src/schema.sql`，成功结束后 web 和 worker 才启动。`pnpm dev`、`pnpm start`、`pnpm worker` 也会先跑 `pnpm db:migrate`。

## 环境变量

| 变量 | 必需 | 说明 |
|---|---|---|
| `DATABASE_URL` | 是 | Postgres 连接串 |
| `BETTER_AUTH_SECRET` | 生产必需 | 会话签名，至少 32 字符 |
| `BETTER_AUTH_URL` | 生产必需 | 面板对外地址，如 `https://status.example.com` |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | 登录后台时必需 | GitHub OAuth。回调为 `{BETTER_AUTH_URL}/api/auth/callback/github` |
| `INITIAL_ADMIN_EMAIL` | 否 | 首个管理员邮箱，须与 GitHub 账号邮箱一致。每次建表时若名单中还没有该邮箱，会写入一条管理员邀请。清空后不再补回。 |
| `CHECK_POLL_INTERVAL_SECONDS` | 否 | 首次默认 270，之后以数据库设置为准 |
| `CHECK_CONCURRENCY` | 否 | 首次默认 30 |
| `HISTORY_RETENTION_DAYS` | 否 | 首次默认 30 |
| `OFFICIAL_STATUS_CHECK_INTERVAL_SECONDS` | 否 | 首次默认 300 |

首个管理员用 `INITIAL_ADMIN_EMAIL` 写入。之后的邀请在管理后台维护，存在 `admin_users`。能被邀请的都是管理员。GitHub 账号邮箱必须与邀请邮箱一致。

访问统计走 Umami。地址、网站 ID、API 密钥，以及跟踪代码和记录器代码的开关，都在 `/admin/settings` 填写，不读环境变量。公开页面按开关加载 `script.js` 和 `recorder.js`。记录器依赖跟踪代码。管理后台「访问」按北京时间读取浏览量、访问、页面、来源、地区和设备。API 密钥只放在服务端。

## 对外接口

`GET /api/v1/status?group=&model=` 的字段与迁移前一致。数据来自快照，并用快照版本生成 ETag。
