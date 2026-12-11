import {
  deleteAdminUser,
  deleteConfig,
  deleteGroup,
  deleteModel,
  deleteNotification,
  deleteTemplate,
  listConfigs,
  saveRuntimeSettings,
  upsertAdminUser,
  upsertConfig,
  upsertGroup,
  upsertModel,
  upsertNotification,
  upsertTemplate,
} from "@check-cx/db";
import { canManageGroup, isProviderType, type Actor, type ProviderType } from "@check-cx/domain";

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}

function jsonRecord(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("JSON 必须是对象");
  return parsed as Record<string, unknown>;
}

function headerRecord(raw: string): Record<string, string> | null {
  const value = jsonRecord(raw);
  if (!value) return null;
  const headers: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) headers[key] = String(item);
  return headers;
}

export async function handleAdminAction(actor: Actor, form: FormData): Promise<void> {
  const op = text(form, "op");
  const adminOnly = new Set([
    "save-template",
    "delete-template",
    "save-model",
    "delete-model",
    "save-group",
    "delete-group",
    "save-notification",
    "delete-notification",
    "save-user",
    "delete-user",
    "save-settings",
  ]);
  if (adminOnly.has(op) && actor.role !== "admin") throw new Error("需要管理员权限");

  if (op === "save-template") {
    await upsertTemplate({
      id: text(form, "id") || undefined,
      name: text(form, "name"),
      type: text(form, "type"),
      requestHeader: headerRecord(text(form, "requestHeader")),
      metadata: jsonRecord(text(form, "metadata")),
    });
    return;
  }
  if (op === "delete-template") return deleteTemplate(text(form, "id"));
  if (op === "save-model") {
    await upsertModel({
      id: text(form, "id") || undefined,
      type: text(form, "type"),
      model: text(form, "model"),
      templateId: text(form, "templateId") || null,
    });
    return;
  }
  if (op === "delete-model") return deleteModel(text(form, "id"));
  if (op === "save-config") {
    const type = text(form, "type");
    if (!isProviderType(type)) throw new Error("提供商类型无效");
    const groupName = text(form, "groupName") || null;
    if (!canManageGroup(actor, groupName)) throw new Error("无权管理该分组");
    if (text(form, "id")) {
      const configs = await listConfigs();
      const current = configs.find((item) => item.id === text(form, "id"));
      if (!current || !canManageGroup(actor, current.groupName)) throw new Error("无权管理该配置");
    }
    await upsertConfig({
      id: text(form, "id") || undefined,
      name: text(form, "name"),
      type: type as ProviderType,
      modelId: text(form, "modelId"),
      endpoint: text(form, "endpoint"),
      apiKey: text(form, "apiKey"),
      enabled: form.get("enabled") === "on",
      isMaintenance: form.get("isMaintenance") === "on",
      groupName,
    });
    return;
  }
  if (op === "delete-config") {
    const configs = await listConfigs();
    const current = configs.find((item) => item.id === text(form, "id"));
    if (!current || !canManageGroup(actor, current.groupName)) throw new Error("无权管理该配置");
    await deleteConfig(text(form, "id"));
    return;
  }
  if (op === "save-group") {
    await upsertGroup({
      id: text(form, "id") || undefined,
      groupName: text(form, "groupName"),
      websiteUrl: text(form, "websiteUrl") || null,
      tags: text(form, "tags"),
    });
    return;
  }
  if (op === "delete-group") return deleteGroup(text(form, "id"));
  if (op === "save-notification") {
    const level = text(form, "level");
    if (level !== "info" && level !== "warning" && level !== "error") throw new Error("通知级别无效");
    await upsertNotification({
      id: text(form, "id") || undefined,
      message: text(form, "message"),
      isActive: form.get("isActive") === "on",
      level,
    });
    return;
  }
  if (op === "delete-notification") return deleteNotification(text(form, "id"));
  if (op === "save-user") {
    const role = text(form, "role");
    if (role !== "admin" && role !== "member") throw new Error("角色无效");
    await upsertAdminUser({
      id: text(form, "id") || undefined,
      email: text(form, "email"),
      role,
      groupName: text(form, "groupName") || null,
      isActive: form.get("isActive") === "on",
    });
    return;
  }
  if (op === "delete-user") return deleteAdminUser(text(form, "id"));
  if (op === "save-settings") {
    await saveRuntimeSettings({
      pollIntervalSeconds: Number(text(form, "pollIntervalSeconds")),
      concurrency: Number(text(form, "concurrency")),
      retentionDays: Number(text(form, "retentionDays")),
      officialStatusIntervalSeconds: Number(text(form, "officialStatusIntervalSeconds")),
    });
    return;
  }
  throw new Error("未知操作");
}
