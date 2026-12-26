# 扩展检查器

新的检查实现在 `packages/checker`。页面请求不调用模型，检查只在 `apps/worker` 里跑。

# 扩展 Provider 与官方状态

先评估是否真的需要新增类型：

- 若目标服务兼容 OpenAI Chat Completions 或 Responses，直接用 `type = openai` 并配置对应地址，不必改代码。
- 仅当协议与现有 Provider 明显不同，才新增 Provider 类型。

当前类型在 `packages/domain`：`openai`、`anthropic`、`gemini`。接口名在 `API_STYLES`：

- openai：`openai-completions`、`openai-responses`
- anthropic：`native`
- gemini：`native`、`chat`（OpenAI 兼容）

## 1. 扩展 Provider 类型

### 1.1 数据库

类型存在普通文本列里，没有 Postgres 枚举。新增类型时改：

- `packages/domain/src/index.ts` 的 `ProviderType`、`API_STYLES`、`defaultApiStyle`、`isProviderType`
- `packages/migrate/src/schema.sql` 里给 `check_connections.type`、`check_models.type`、`check_request_templates.type` 放宽 `CHECK`，并更新 `check_connections` 的 `api_style` 约束

连接上的类型和接口在 `check_connections.type`、`check_connections.api_style`。模型名在 `check_models`。一条被检测的模型是 `check_configs` 的一行，模板挂在 `check_configs.template_id`。

### 1.2 管理后台

`apps/web/components/admin/meta.ts` 的 `PROVIDERS` 和 `apiStyleLabel` 要补上新类型和接口名。连接表单会按这些选项展示。

## 2. 实现健康检查

健康检查由 `packages/checker/src/run.ts` 的 `createModel` 负责。

步骤：

1. 在 `createModel` 中新增分支，返回 AI SDK 模型。
2. 选择对应的 Provider SDK。OpenAI 兼容接口可用 `@ai-sdk/openai-compatible`。
3. 自定义请求头和 metadata 放在 `check_request_templates`，再绑到该连接模型的 `check_configs.template_id`。
4. 若新类型也要在后台拉取模型列表，同时改 `packages/checker/src/models.ts`。

示例结构（仅示意）：

```ts
if (target.type === "myvendor") {
  const provider = createOpenAICompatible({
    name: "myvendor",
    apiKey: target.apiKey,
    baseURL,
    fetch: fetchImpl,
  });
  return { model: provider(modelId), reasoningEffort: undefined };
}
```

超时、错误和密钥脱敏继续走 `run.ts` 与 `sanitize.ts`，不要把 API key 写进返回消息。

## 3. 官方状态检查（可选）

官方状态在 `packages/official-status/src/index.ts`。worker 在 `apps/worker/src/index.ts` 里按间隔调用 `checkOpenAIStatus` 和 `checkAnthropicStatus`，再写入 `saveOfficialStatus`。

步骤：

1. 在 `packages/official-status/src/index.ts` 增加 `check<Provider>Status()`。
2. 在 worker 的官方状态刷新里调用它，并用稳定的 provider 名保存。

## 4. 配置

优先在管理后台新建连接、拉取模型并勾选。需要手写 SQL 时：

```sql
INSERT INTO check_request_templates (name, type)
VALUES ('myvendor-default', 'myvendor');

INSERT INTO check_models (type, model)
VALUES ('myvendor', 'my-model');

-- 先改 schema.sql 里的类型 CHECK，再插入。
INSERT INTO check_connections (name, type, api_style, endpoint, api_key, enabled, group_name)
VALUES (
  'MyVendor 主力',
  'myvendor',
  'openai-completions',
  'https://api.myvendor.com/v1',
  'sk-xxx',
  true,
  'myvendor'
);

INSERT INTO check_configs (connection_id, model_id, template_id, enabled)
SELECT c.id, m.id, t.id, true
FROM check_connections c
JOIN check_models m ON m.type = 'myvendor' AND m.model = 'my-model'
JOIN check_request_templates t ON t.name = 'myvendor-default' AND t.type = 'myvendor'
WHERE c.name = 'MyVendor 主力';
```

密钥只写在 `check_connections.api_key`。

## 5. 验证清单

- worker 日志出现新模型的检查记录
- 公开面板能看到该模型与延迟
- 官方状态（若已实现）显示正确
- `GET /api/v1/status` 返回新模型
