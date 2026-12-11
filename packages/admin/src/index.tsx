import {
  getRuntimeSettings,
  listAdminUsers,
  listConfigs,
  listGroups,
  listModels,
  listNotifications,
  listTemplates,
} from "@check-cx/db";
import type { Actor } from "@check-cx/domain";
import { handleAdminAction } from "./actions.ts";

const NAV = [
  ["configs", "检测配置"],
  ["models", "模型"],
  ["templates", "模板"],
  ["groups", "分组"],
  ["notifications", "通知"],
  ["users", "用户"],
  ["settings", "运行设置"],
] as const;

function maskKey(value: string): string {
  if (value.length <= 4) return "••••";
  return `••••${value.slice(-4)}`;
}

export async function AdminScreen({ actor, section }: { actor: Actor; section: string }) {
  const current = NAV.some(([id]) => id === section) ? section : "configs";
  const [templates, models, configs, groups, notifications, users, settings] = await Promise.all([
    listTemplates(),
    listModels(),
    listConfigs(),
    listGroups(),
    listNotifications(),
    actor.role === "admin" ? listAdminUsers() : Promise.resolve([]),
    getRuntimeSettings(),
  ]);
  const visibleConfigs = configs.filter((config) => actor.role === "admin" || config.groupName === actor.groupName);
  const visibleModels = actor.role === "admin" ? models : models;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 text-sm text-zinc-900 dark:text-zinc-100">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <a href="/" className="text-zinc-500">返回面板</a>
          <h1 className="text-2xl font-semibold">管理后台</h1>
          <p className="text-zinc-500">{actor.email} · {actor.role}{actor.groupName ? ` · ${actor.groupName}` : ""}</p>
        </div>
        <form action="/admin/sign-out" method="post"><button className="rounded-lg border px-3 py-1">退出</button></form>
      </header>
      <nav className="mb-6 flex flex-wrap gap-2">
        {NAV.filter(([id]) => actor.role === "admin" || id === "configs").map(([id, label]) => (
          <a key={id} href={`/admin/${id}`} className={`rounded-full px-3 py-1 ${current === id ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "bg-zinc-100 dark:bg-zinc-800"}`}>{label}</a>
        ))}
      </nav>
      {current === "configs" ? <Configs actor={actor} configs={visibleConfigs} models={visibleModels} /> : null}
      {current === "models" && actor.role === "admin" ? <Models models={models} templates={templates} /> : null}
      {current === "templates" && actor.role === "admin" ? <Templates templates={templates} /> : null}
      {current === "groups" && actor.role === "admin" ? <Groups groups={groups} /> : null}
      {current === "notifications" && actor.role === "admin" ? <Notifications notifications={notifications} /> : null}
      {current === "users" && actor.role === "admin" ? <Users users={users} /> : null}
      {current === "settings" && actor.role === "admin" ? <Settings settings={settings} /> : null}
    </main>
  );
}

function Field({ name, label, defaultValue = "", type = "text" }: { name: string; label: string; defaultValue?: string; type?: string }) {
  return (
    <label className="block">
      <span className="text-zinc-500">{label}</span>
      <input name={name} type={type} defaultValue={defaultValue} className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1" />
    </label>
  );
}

function Configs({
  actor,
  configs,
  models,
}: {
  actor: Actor;
  configs: Awaited<ReturnType<typeof listConfigs>>;
  models: Awaited<ReturnType<typeof listModels>>;
}) {
  return (
    <section className="space-y-4">
      <form action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3 md:grid-cols-2">
        <input type="hidden" name="op" value="save-config" />
        <Field name="name" label="名称" />
        <label className="block">类型
          <select name="type" className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1">
            <option value="openai">openai</option>
            <option value="anthropic">anthropic</option>
            <option value="gemini">gemini</option>
          </select>
        </label>
        <label className="block">模型
          <select name="modelId" className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1">
            {models.map((model) => <option key={model.id} value={model.id}>{model.type}/{model.model}</option>)}
          </select>
        </label>
        <Field name="endpoint" label="端点" />
        <Field name="apiKey" label="API key" type="password" />
        <Field name="groupName" label="分组" defaultValue={actor.groupName ?? ""} />
        <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked />启用</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="isMaintenance" />维护</label>
        <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white dark:bg-zinc-100 dark:text-zinc-900">新建</button>
      </form>
      <ul className="space-y-2">
        {configs.map((config) => (
          <li key={config.id} className="rounded-xl border p-3">
            <form action="/api/admin" method="post" className="grid gap-2 md:grid-cols-2">
              <input type="hidden" name="op" value="save-config" />
              <input type="hidden" name="id" value={config.id} />
              <Field name="name" label="名称" defaultValue={config.name} />
              <Field name="type" label="类型" defaultValue={config.type} />
              <Field name="modelId" label="模型 ID" defaultValue={config.modelId} />
              <Field name="endpoint" label="端点" defaultValue={config.endpoint} />
              <Field name="apiKey" label={`API key（${maskKey(config.apiKey)}，留空不改）`} type="password" />
              <Field name="groupName" label="分组" defaultValue={config.groupName ?? ""} />
              <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={config.enabled} />启用</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="isMaintenance" defaultChecked={config.isMaintenance} />维护</label>
              <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white dark:bg-zinc-100 dark:text-zinc-900">保存</button>
            </form>
            <form action="/api/admin" method="post" className="mt-2">
              <input type="hidden" name="op" value="delete-config" />
              <input type="hidden" name="id" value={config.id} />
              <button className="text-red-600">删除</button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Templates({ templates }: { templates: Awaited<ReturnType<typeof listTemplates>> }) {
  return (
    <section className="space-y-3">
      <form action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
        <input type="hidden" name="op" value="save-template" />
        <Field name="name" label="名称" />
        <Field name="type" label="类型" defaultValue="openai" />
        <Field name="requestHeader" label="请求头 JSON" />
        <Field name="metadata" label="metadata JSON" />
        <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">新建模板</button>
      </form>
      {templates.map((template) => (
        <form key={template.id} action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
          <input type="hidden" name="op" value="save-template" />
          <input type="hidden" name="id" value={template.id} />
          <Field name="name" label="名称" defaultValue={template.name} />
          <Field name="type" label="类型" defaultValue={template.type} />
          <Field name="requestHeader" label="请求头 JSON" defaultValue={JSON.stringify(template.requestHeader ?? {})} />
          <Field name="metadata" label="metadata JSON" defaultValue={JSON.stringify(template.metadata ?? {})} />
          <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">保存</button>
        </form>
      ))}
    </section>
  );
}

function Models({
  models,
  templates,
}: {
  models: Awaited<ReturnType<typeof listModels>>;
  templates: Awaited<ReturnType<typeof listTemplates>>;
}) {
  return (
    <section className="space-y-3">
      <form action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
        <input type="hidden" name="op" value="save-model" />
        <Field name="type" label="类型" defaultValue="openai" />
        <Field name="model" label="模型名" />
        <label>模板
          <select name="templateId" className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1">
            <option value="">无</option>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
          </select>
        </label>
        <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">新建模型</button>
      </form>
      <ul>{models.map((model) => <li key={model.id} className="border-b py-2">{model.type} / {model.model}</li>)}</ul>
    </section>
  );
}

function Groups({ groups }: { groups: Awaited<ReturnType<typeof listGroups>> }) {
  return (
    <section className="space-y-3">
      <form action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
        <input type="hidden" name="op" value="save-group" />
        <Field name="groupName" label="分组名" />
        <Field name="websiteUrl" label="网站" />
        <Field name="tags" label="标签，逗号分隔" />
        <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">新建分组</button>
      </form>
      {groups.map((group) => (
        <form key={group.id} action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
          <input type="hidden" name="op" value="save-group" />
          <input type="hidden" name="id" value={group.id} />
          <Field name="groupName" label="分组名" defaultValue={group.groupName} />
          <Field name="websiteUrl" label="网站" defaultValue={group.websiteUrl ?? ""} />
          <Field name="tags" label="标签" defaultValue={group.tags} />
          <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">保存</button>
        </form>
      ))}
    </section>
  );
}

function Notifications({ notifications }: { notifications: Awaited<ReturnType<typeof listNotifications>> }) {
  return (
    <section className="space-y-3">
      <form action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
        <input type="hidden" name="op" value="save-notification" />
        <Field name="message" label="Markdown" />
        <Field name="level" label="级别 info/warning/error" defaultValue="info" />
        <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked />显示</label>
        <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">发布</button>
      </form>
      {notifications.map((notice) => (
        <form key={notice.id} action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
          <input type="hidden" name="op" value="save-notification" />
          <input type="hidden" name="id" value={notice.id} />
          <Field name="message" label="内容" defaultValue={notice.message} />
          <Field name="level" label="级别" defaultValue={notice.level} />
          <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked={notice.isActive} />显示</label>
          <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">保存</button>
        </form>
      ))}
    </section>
  );
}

function Users({ users }: { users: Awaited<ReturnType<typeof listAdminUsers>> }) {
  return (
    <section className="space-y-3">
      <form action="/api/admin" method="post" className="grid gap-2 rounded-xl border p-3">
        <input type="hidden" name="op" value="save-user" />
        <Field name="email" label="邮箱" />
        <Field name="role" label="admin 或 member" defaultValue="member" />
        <Field name="groupName" label="成员分组" />
        <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked />启用</label>
        <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">邀请</button>
      </form>
      <ul>
        {users.map((user) => (
          <li key={user.id} className="border-b py-2">{user.email} · {user.role} · {user.groupName ?? "全部"} · {user.isActive ? "启用" : "停用"}</li>
        ))}
      </ul>
    </section>
  );
}

function Settings({ settings }: { settings: Awaited<ReturnType<typeof getRuntimeSettings>> }) {
  return (
    <form action="/api/admin" method="post" className="grid max-w-md gap-2 rounded-xl border p-3">
      <input type="hidden" name="op" value="save-settings" />
      <Field name="pollIntervalSeconds" label="检测间隔（秒）" defaultValue={String(settings.pollIntervalSeconds)} />
      <Field name="concurrency" label="并发" defaultValue={String(settings.concurrency)} />
      <Field name="retentionDays" label="保留天数" defaultValue={String(settings.retentionDays)} />
      <Field name="officialStatusIntervalSeconds" label="官方状态间隔（秒）" defaultValue={String(settings.officialStatusIntervalSeconds)} />
      <button className="rounded-lg bg-zinc-900 px-3 py-1 text-white">保存</button>
    </form>
  );
}

export { handleAdminAction };
