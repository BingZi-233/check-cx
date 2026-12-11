<div align="center">

# Check CX

**When your AI API goes down, you should be the first to know.**

English | [简体中文](README_ZH.md)

Check CX continuously probes the availability and latency of AI model APIs like OpenAI / Gemini / Anthropic, and turns the results into a clear, shareable status board — outages become visible instantly, slowness becomes provable.

</div>

![Check CX Dashboard](docs/images/index.png)

## Why Check CX

- **Relay providers are flaky, and you never know which hop is the problem.** Check CX sends real model requests, measuring end-to-end availability — not just whether the port answers.
- **Some relays return fake responses to fool health checkers.** Every Check CX probe is a randomly generated language challenge; a wrong answer marks the endpoint as down — canned-text fake proxies can't hide.
- **When users report issues, you need evidence.** 7/15/30-day uptime stats and a history timeline turn "occasional timeouts" into a quantifiable curve.
- **You need a status page you can put on your site.** Grouped views, website links, and a public read-only status API — works out of the box.

## Highlights

### 🩺 Real-Request Health Checks

No fake probes — every check is a real streaming model call, capturing the true time-to-first-token (immune to endpoints streaming empty chunks to fake latency) plus endpoint ping latency. Supports both Chat Completions and Responses endpoints; Gemini is auto-detected between the native Google API and OpenAI-compatible formats; reasoning models like o1 / GPT-5 / DeepSeek-R1 / QwQ automatically get reasoning-effort configuration.

### 🧠 Random Challenge Validation — Built to Catch Fake Relays

Each check generates a fresh language challenge on the fly (category selection, reading comprehension, state tracking, logical implication, instruction following — 5 difficulty tiers) and requires the model to produce the one correct answer. Random guessing almost never passes — proxies that return canned text get exposed on the spot.

### 📊 Model Capability Assessment

Health checks also sample high-difficulty challenges (tiers 3–5), shown as an intelligence score on each card, with per-tier pass rates on hover. Failing a hard challenge affects the capability score, not the health status — weak models don't flap, but capability differences are visible at a glance.

### 📈 History Timeline & Uptime Stats

Every model card has a response-time timeline and 7/15/30-day uptime stats, so you can instantly tell "rock solid" from "occasionally flaky".

### 🔄 Live Config Reload

Changed a model config in the admin panel? The frontend watches for config changes over SSE and refreshes automatically — no F5 required.

### 🗂️ Grouped Views

Group models by provider or relay, each group with its own tags and website link, plus a dedicated group detail page. A hundred models still stay tidy.

### 📢 Official Status Sync

Automatically polls the official status pages of OpenAI and Anthropic — if your own probes are all green but the provider is having an incident, the cause is obvious.

### 🛠️ Maintenance Mode & Notification Banners

Taking a model offline for maintenance? Enable maintenance mode: the card stays, polling stops, and status no longer turns red. Supports multiple Markdown notification banners in rotation (info / warning / error levels) — enough for maintenance and change announcements.

### 🌐 Read-Only Status API

`GET /api/v1/status` returns structured status data — hook it up to uptime robots, alerting bots, or your own systems.

### 🎨 Dark Mode

One-click light/dark theme toggle, follows your system preference automatically.

### 🏗️ Production-Ready Design

- The panel and the checker are separate processes. Checks run only in the worker; pages read precomputed snapshots.
- Automatic retries on network hiccups — transient aborts never cause false alarms.
- API keys live only in the database and are read only server-side — never in the frontend or the public API.
- History is partitioned by month and dropped by partition when it expires.

## Getting Started

### Docker

`docker-compose.yml` runs PostgreSQL, the panel, and the checker. Tables are created on first start.

```bash
cp .env.example .env
docker compose up -d --build
```

- Panel `http://localhost:3000`
- Admin `http://localhost:3000/admin`

The GitHub OAuth callback is `http://localhost:3000/api/auth/callback/github`. Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `BETTER_AUTH_SECRET`, then invite the email in `admin_users`.

### Local development

Requirements: Node.js >= 22, pnpm 10, PostgreSQL 17.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
pnpm worker
```

To import an existing Supabase database, set `SOURCE_DATABASE_URL` and `DATABASE_URL`, then run `pnpm migrate:supabase`. Primary keys are preserved. Supabase Auth user ids are not.

## Admin

Models, templates, check configs, groups, notifications, invites, and runtime settings live at `/admin`. Members can manage only their own group.

## Configuration

See [Operations](docs/OPERATIONS.md). Poll interval, concurrency, and retention can be changed in admin; environment variables are only the initial defaults.

### Status API

- `GET /api/v1/status?group=...&model=...` — public read-only status, same response shape as before

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Operations](docs/OPERATIONS.md)
- [Extending Providers](docs/EXTENDING_PROVIDERS.md)

## License

[MIT](LICENSE)
