<div align="center">

# Check CX

**你的 AI API 挂了，第一个知道的人应该是你。**

[English](README.md) | 简体中文

Check CX 持续探测 OpenAI / Gemini / Anthropic 等 AI 模型 API 的可用性与延迟，把结果变成一块清晰、可直接分享的状态面板——挂了立刻可见，慢了有据可查。

</div>

![Check CX Dashboard](docs/images/index.png)

## 为什么需要 Check CX

- **中转站不稳定，但你不知道是哪一环的问题。** Check CX 直接发真实模型请求，测的是端到端可用性，不只是端口通不通。
- **有些中转会返回假响应糊弄探测器。** Check CX 每次检查都是一道随机语言挑战题，答案对不上就判故障——固定文本的假中转无处遁形。
- **用户报障时，你需要证据。** 7/15/30 天可用性统计与历史时间线，让"偶发超时"变成可量化的曲线。
- **你需要一块能直接挂官网的状态页。** 分组视图、官网链接、公开只读状态 API，开箱即用。

## 功能亮点

### 🩺 真实请求健康检查

不做假探测——每个检查都是一次流式真实模型调用，采集真实首字延迟（防端点吐空流伪造数据）与端点 Ping 延迟。支持 Chat Completions 与 Responses 端点；Gemini 自动识别原生 Google API 与 OpenAI 兼容格式；o1 / GPT-5 / DeepSeek-R1 / QwQ 等推理模型自动配置推理强度。

### 🧠 随机挑战验证，专治假中转

每次检查动态生成一道语言挑战题（分类选择、阅读理解、状态追踪、逻辑蕴涵、指令遵循，5 档难度），要求模型给出唯一正确答案。瞎猜命中率极低——返回固定文本的假代理当场现形。

### 📊 模型能力评估

健康检查顺带采样高难度挑战（难度 3–5），卡片上展示智能评估得分，悬停可看各难度档通过率。答错高难题不影响健康状态，只影响能力分——弱模型不会健康抖动，但能力差异一目了然。

### 📈 历史时间线与可用性统计

每个模型卡片都有响应时间线与 7/15/30 天可用率统计，一眼看出"一直稳"还是"间歇抽风"。

### 🔄 配置实时生效

管理后台改了模型配置？前端通过 SSE 监听配置变更，面板自动刷新，不用手搓 F5。

### 🗂️ 分组展示

按供应商或中转站分组展示，每个分组可配置标签与官网链接，独立分组详情页。挂一百个模型也不乱。

### 📢 官方状态联动

自动轮询 OpenAI 与 Anthropic 官方状态页——自家探测全绿但官方在事故，问题在哪一目了然。

### 🛠️ 维护模式与通知横幅

某个模型要下线维护？开启维护模式：卡片保留、停止轮询、状态不再变红。支持多条 Markdown 通知横幅轮播（info / warning / error 三级），公告维护、变更都够用。

### 🌐 只读状态 API

`GET /api/v1/status` 输出结构化状态数据，接 uptime robot、告警机器人或你自己的系统都可以。

### 🎨 深色模式

亮暗主题一键切换，自动跟随系统。

### 🏗️ 生产级设计

- 面板和检查器分成两个进程。检查只在 worker 里跑，页面只读已经算好的快照。
- 网络抖动自动重试，偶发 aborted 不误报。
- API key 只存数据库、只在服务端读取，绝不出现在前端或公开接口里。
- 历史按月分区，过期直接卸分区。

## 快速开始

### Docker

`docker-compose.yml` 只包含 PostgreSQL、面板和检查进程。首次启动自动建表。

```bash
cp .env.example .env
docker compose up -d --build
```

- 面板 `http://localhost:3000`
- 管理后台 `http://localhost:3000/admin`

GitHub OAuth 的回调地址是 `http://localhost:3000/api/auth/callback/github`。在 `.env` 填 `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`、`BETTER_AUTH_SECRET`，并把邀请邮箱写入 `admin_users`。

### 本地开发

要求 Node.js >= 22、pnpm 10、PostgreSQL 17。

```bash
pnpm install
cp .env.example .env.local
pnpm dev
pnpm worker
```

已有旧 Supabase 库时，用 `SOURCE_DATABASE_URL` 和 `DATABASE_URL` 运行 `pnpm migrate:supabase`。主键会保留，Supabase Auth 的用户 id 不会迁移。

## 管理后台

模型、模板、检测配置、分组、通知、邀请用户和运行设置都在 `/admin`。成员只能管理自己的分组。

## 配置参考

环境变量见 [运维手册](docs/OPERATIONS.md)。检测间隔、并发和保留天数可以在后台修改；环境变量只作为首次默认值。

### 状态 API

- `GET /api/v1/status?group=...&model=...` — 对外只读状态，字段与原先兼容

## 文档

- [架构说明](docs/ARCHITECTURE.md)
- [运维手册](docs/OPERATIONS.md)
- [Provider 扩展](docs/EXTENDING_PROVIDERS.md)

## 许可证

[MIT](LICENSE)
