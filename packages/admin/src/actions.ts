import {
  batchDeleteConnections,
  batchSetConnectionsEnabled,
  batchUpdateConnections,
  deleteAdminUser,
  deleteConnection,
  deleteGroup,
  deleteModel,
  deleteNotification,
  deleteTemplate,
  listConnections,
  saveRuntimeSettings,
  saveSiteSettings,
  upsertAdminUser,
  upsertConnection,
  upsertGroup,
  upsertModel,
  upsertNotification,
  upsertTemplate,
  type SiteAssetWrite,
} from "@check-cx/db";
import {
  acceptSiteImage,
  canManageGroup,
  isApiStyleFor,
  isProviderType,
  parseFooterLinks,
  parsePublicHttpUrl,
  parseSiteDescription,
  parseSiteFooterText,
  parseSiteTitle,
  parseThemeColor,
  SITE_IMAGE_MAX_BYTES,
  type Actor,
  type ProviderType,
} from "@check-cx/domain";

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}

function texts(form: FormData, key: string): string[] {
  return [...new Set(form.getAll(key).map((item) => String(item).trim()).filter(Boolean))];
}

function optionalText(form: FormData, key: string): string | undefined {
  const value = text(form, key);
  return value ? value : undefined;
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
    "save-site",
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
  if (op === "save-connection") {
    const type = text(form, "type");
    if (!isProviderType(type)) throw new Error("提供商类型无效");
    const groupName = text(form, "groupName") || null;
    if (!canManageGroup(actor, groupName)) throw new Error("无权管理该分组");
    if (text(form, "id")) {
      const connections = await listConnections();
      const current = connections.find((item) => item.id === text(form, "id"));
      if (!current || !canManageGroup(actor, current.groupName)) throw new Error("无权管理该连接");
    }
    const apiStyle = text(form, "apiStyle");
    if (!isApiStyleFor(type, apiStyle)) throw new Error("接口与提供商类型不匹配");
    const names = form.getAll("models").map((item) => String(item).trim());
    const flags = form.getAll("modelEnabled").map((item) => String(item));
    if (names.length !== flags.length) throw new Error("模型状态无效");
    const models: { name: string; enabled: boolean }[] = [];
    const seen = new Set<string>();
    for (let index = 0; index < names.length; index += 1) {
      const name = names[index];
      const flag = flags[index];
      if (!name || seen.has(name)) continue;
      if (flag !== "on" && flag !== "off") throw new Error("模型状态无效");
      seen.add(name);
      models.push({ name, enabled: flag === "on" });
    }
    await upsertConnection({
      id: text(form, "id") || undefined,
      name: text(form, "name"),
      type: type as ProviderType,
      endpoint: text(form, "endpoint"),
      apiStyle,
      apiKey: text(form, "apiKey"),
      enabled: form.get("enabled") === "on",
      isMaintenance: form.get("isMaintenance") === "on",
      groupName,
      models,
    });
    return;
  }
  if (op === "batch-update-connections") {
    const ids = texts(form, "ids");
    const selected = await ownedConnections(actor, ids);
    const endpoint = optionalText(form, "endpoint");
    const apiKey = optionalText(form, "apiKey");
    const apiStyle = optionalText(form, "apiStyle");
    const groupName = optionalText(form, "groupName");
    if (!endpoint && !apiKey && !apiStyle && groupName === undefined) throw new Error("没有要修改的字段");
    if (groupName !== undefined && !canManageGroup(actor, groupName)) throw new Error("无权管理该分组");
    if (apiStyle) {
      for (const connection of selected) {
        if (!isProviderType(connection.type) || !isApiStyleFor(connection.type, apiStyle)) {
          throw new Error(`接口与「${connection.name}」的类型不匹配`);
        }
      }
    }
    await batchUpdateConnections({ ids, endpoint, apiKey, apiStyle, groupName });
    return;
  }
  if (op === "batch-delete-connections") {
    const ids = texts(form, "ids");
    await ownedConnections(actor, ids);
    await batchDeleteConnections(ids);
    return;
  }
  if (op === "batch-set-enabled") {
    const enabled = text(form, "enabled");
    if (enabled !== "on" && enabled !== "off") throw new Error("启用状态无效");
    const ids = texts(form, "ids");
    await ownedConnections(actor, ids);
    await batchSetConnectionsEnabled(ids, enabled === "on");
    return;
  }
  if (op === "delete-connection") {
    const connections = await listConnections();
    const current = connections.find((item) => item.id === text(form, "id"));
    if (!current || !canManageGroup(actor, current.groupName)) throw new Error("无权管理该连接");
    await deleteConnection(text(form, "id"));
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
  if (op === "save-site") {
    const texts = form.getAll("footerLinkText").map((item) => String(item));
    const urls = form.getAll("footerLinkUrl").map((item) => String(item));
    if (texts.length !== urls.length) throw new Error("页脚链接无效");
    await saveSiteSettings({
      title: parseSiteTitle(text(form, "title")),
      description: parseSiteDescription(text(form, "description")),
      footerText: parseSiteFooterText(text(form, "footerText")),
      footerLinks: parseFooterLinks(texts.map((label, index) => ({ text: label, url: urls[index] ?? "" }))),
      themeColor: parseThemeColor(text(form, "themeColor")),
      logo: await readAsset(form, "logo", "Logo"),
      favicon: await readAsset(form, "favicon", "Favicon"),
    });
    return;
  }
  throw new Error("未知操作");
}

async function readAsset(form: FormData, prefix: "logo" | "favicon", label: string): Promise<SiteAssetWrite> {
  const source = text(form, `${prefix}Source`);
  if (source === "" || source === "keep") return { mode: "keep" };
  if (source === "clear") return { mode: "clear" };
  if (source === "url") return { mode: "url", url: parsePublicHttpUrl(text(form, `${prefix}Url`), `${label} 链接`) };
  if (source !== "upload") throw new Error(`${label}来源无效`);
  const file = form.get(`${prefix}File`);
  if (!(file instanceof Blob) || file.size === 0) throw new Error(`请上传${label}图片`);
  if (file.size > SITE_IMAGE_MAX_BYTES) throw new Error("图片不能超过 1MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const declared = file instanceof File ? file.type : "";
  return { mode: "upload", data: bytes, mime: acceptSiteImage(bytes, declared) };
}

async function ownedConnections(actor: Actor, ids: string[]) {
  if (ids.length === 0) throw new Error("请选择连接");
  const connections = await listConnections();
  return ids.map((id) => {
    const current = connections.find((item) => item.id === id);
    if (!current || !canManageGroup(actor, current.groupName)) throw new Error("无权管理该连接");
    return current;
  });
}
