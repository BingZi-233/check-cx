import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { canonicalApiStyle, isProviderType, legacyRequestQuery, normalizeBaseURL, normalizeRequestQuery, typesMatch, type ApiStyle, type ConnectionBundleItem, type GroupBundleItem, type NotificationBundleItem, type ProviderType, type Role, type TemplateBundleItem, type UserBundleItem } from "@check-cx/domain";
import { getDb } from "./client.ts";
import { bumpRevision } from "./revision.ts";
import { adminUsers, checkConfigs, checkConnections, checkModels, checkRequestTemplates, groupInfo, systemNotifications } from "./schema.ts";
import { syncSnapshotIdentity } from "./snapshots.ts";
export async function upsertTemplate(input: { id?: string; name: string; type: string; requestHeader: Record<string, string> | null; metadata: Record<string, unknown> | null }): Promise<void> {
  if (!isProviderType(input.type)) throw new Error("提供商类型无效");
  const name = input.name.trim().toLowerCase();
  if (!name) throw new Error("名称不能为空");
  const now = new Date();
  const values = { name, type: input.type, requestHeader: input.requestHeader, metadata: input.metadata, updatedAt: now };
  if (input.id) await getDb().update(checkRequestTemplates).set(values).where(eq(checkRequestTemplates.id, input.id));
  else await getDb().insert(checkRequestTemplates).values({ ...values, createdAt: now });
  await bumpRevision();
}
export async function deleteTemplate(id: string): Promise<void> {
  await getDb().delete(checkRequestTemplates).where(eq(checkRequestTemplates.id, id));
  await bumpRevision();
}
function catalogSlug(metadata: Record<string, unknown> | null): string {
  return metadata && typeof metadata.model === "string" ? metadata.model.trim() : "";
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function mergeCatalogMetadata(current: Record<string, unknown> | null, incoming: Record<string, unknown>): Record<string, unknown> {
  const metadata = { ...(current ?? {}), ...incoming };
  if (!Object.hasOwn(incoming, "reasoning")) delete metadata.reasoning;
  else if (isRecord(current?.reasoning) && isRecord(incoming.reasoning)) metadata.reasoning = { ...current.reasoning, ...incoming.reasoning };
  return metadata;
}
type TemplateWriter = Pick<ReturnType<typeof getDb>, "select" | "update">;
async function attachTemplate(db: TemplateWriter, templateId: string, type: string, modelNames: string[], now: Date): Promise<void> {
  const names = [...new Set(modelNames.map((name) => name.trim()).filter(Boolean))];
  if (names.length === 0) return;
  const models = await db.select({ id: checkModels.id }).from(checkModels).where(and(eq(checkModels.type, type), inArray(checkModels.model, names)));
  const modelIds = models.map((row) => row.id);
  if (modelIds.length === 0) return;
  await db.update(checkConfigs).set({ templateId, updatedAt: now }).where(and(inArray(checkConfigs.modelId, modelIds), or(isNull(checkConfigs.templateId), eq(checkConfigs.templateId, templateId))));
}
function bundleModelNames(row: TemplateBundleItem): string[] {
  if (row.models !== undefined) return row.models;
  const slug = catalogSlug(row.metadata);
  return slug ? [slug] : [];
}
function mergeCatalogHeaders(current: Record<string, string> | null, incoming: Record<string, string> | null): Record<string, string> | null {
  return incoming ? { ...(current ?? {}), ...incoming } : current;
}
export async function importCatalogTemplates(rows: Array<{ name: string; model: string; type?: string; requestHeader: Record<string, string> | null; metadata: Record<string, unknown> }>): Promise<void> {
  if (rows.length === 0) throw new Error("文件里没有可导入的模型");
  const now = new Date();
  await getDb().transaction(async (tx) => {
    const templates = await tx.select().from(checkRequestTemplates);
    const templateBySlug = new Map<string, (typeof templates)[number]>();
    for (const template of templates) {
      const slug = catalogSlug(template.metadata);
      if (slug) templateBySlug.set(slug, template);
    }
    for (const row of rows) {
      const current = templateBySlug.get(row.model);
      let templateId = current?.id;
      if (templateId) {
        await tx.update(checkRequestTemplates).set({
          name: row.name, type: row.type ?? "openai", requestHeader: mergeCatalogHeaders(current?.requestHeader ?? null, row.requestHeader),
          metadata: mergeCatalogMetadata(current?.metadata ?? null, row.metadata), updatedAt: now,
        }).where(eq(checkRequestTemplates.id, templateId));
      } else {
        const inserted = await tx.insert(checkRequestTemplates).values({
          name: row.name, type: row.type ?? "openai", requestHeader: row.requestHeader, metadata: row.metadata, createdAt: now, updatedAt: now,
        }).returning({ id: checkRequestTemplates.id });
        templateId = inserted[0]?.id;
        if (!templateId) throw new Error("创建模板失败");
        templateBySlug.set(row.model, { id: templateId, name: row.name, type: row.type ?? "openai", requestHeader: row.requestHeader, metadata: row.metadata, createdAt: now, updatedAt: now });
      }
      await attachTemplate(tx, templateId, row.type ?? "openai", [row.model], now);
    }
  });
  await bumpRevision();
}
export async function importTemplateBundle(rows: TemplateBundleItem[]): Promise<void> {
  if (rows.length === 0) throw new Error("文件里没有模板");
  for (const row of rows) if (!isProviderType(row.type)) throw new Error("提供商类型无效");
  const now = new Date();
  await getDb().transaction(async (tx) => {
    const templates = await tx.select().from(checkRequestTemplates);
    type TemplateRow = (typeof templates)[number];
    const byId = new Map<string, TemplateRow>();
    const bySlug = new Map<string, TemplateRow>();
    const byName = new Map<string, TemplateRow>();
    const remember = (template: TemplateRow) => {
      byId.set(template.id, template);
      const slug = catalogSlug(template.metadata);
      if (slug) bySlug.set(`${template.type}\0${slug}`, template);
      byName.set(`${template.type}\0${template.name}`, template);
    };
    const forget = (template: TemplateRow) => {
      const slug = catalogSlug(template.metadata);
      const slugKey = slug ? `${template.type}\0${slug}` : "";
      if (slugKey && bySlug.get(slugKey)?.id === template.id) bySlug.delete(slugKey);
      const nameKey = `${template.type}\0${template.name}`;
      if (byName.get(nameKey)?.id === template.id) byName.delete(nameKey);
    };
    for (const template of templates) remember(template);
    const claimed = new Set<string>();
    for (const row of rows) {
      const slug = catalogSlug(row.metadata);
      const current = (row.id ? byId.get(row.id) : undefined) ?? (slug ? bySlug.get(`${row.type}\0${slug}`) : undefined) ?? byName.get(`${row.type}\0${row.name}`);
      if (current && claimed.has(current.id)) throw new Error("模板包里有重复的模板");
      let templateId = current?.id;
      if (current && templateId) {
        forget(current);
        await tx.update(checkRequestTemplates).set({ name: row.name, type: row.type, requestHeader: row.requestHeader, metadata: row.metadata, updatedAt: now }).where(eq(checkRequestTemplates.id, templateId));
        remember({ ...current, name: row.name, type: row.type, requestHeader: row.requestHeader, metadata: row.metadata, updatedAt: now });
        claimed.add(templateId);
      } else {
        const inserted = await tx.insert(checkRequestTemplates).values({ name: row.name, type: row.type, requestHeader: row.requestHeader, metadata: row.metadata, createdAt: now, updatedAt: now }).returning({ id: checkRequestTemplates.id });
        templateId = inserted[0]?.id;
        if (!templateId) throw new Error("创建模板失败");
        remember({ id: templateId, name: row.name, type: row.type, requestHeader: row.requestHeader, metadata: row.metadata, createdAt: now, updatedAt: now });
        claimed.add(templateId);
      }
      await attachTemplate(tx, templateId, row.type, bundleModelNames(row), now);
    }
  });
  await bumpRevision();
}
type QueryDb = Pick<ReturnType<typeof getDb>, "select" | "insert">;
async function ensureModel(db: QueryDb, type: ProviderType, model: string): Promise<string> {
  const name = model.trim();
  if (!name) throw new Error("模型名不能为空");
  const found = await db.select({ id: checkModels.id }).from(checkModels).where(and(eq(checkModels.type, type), eq(checkModels.model, name))).limit(1);
  if (found[0]) return found[0].id;
  const now = new Date();
  const inserted = await db.insert(checkModels).values({ type, model: name, createdAt: now, updatedAt: now }).onConflictDoNothing({ target: [checkModels.type, checkModels.model] }).returning({ id: checkModels.id });
  if (inserted[0]?.id) return inserted[0].id;
  const again = await db.select({ id: checkModels.id }).from(checkModels).where(and(eq(checkModels.type, type), eq(checkModels.model, name))).limit(1);
  if (again[0]) return again[0].id;
  throw new Error("创建模型失败");
}
function requireStyle(type: ProviderType, style: string): ApiStyle {
  const canonical = canonicalApiStyle(type, style);
  if (!canonical) throw new Error("接口与提供商类型不匹配");
  return canonical;
}
export type ConnectionModelInput = { name: string; enabled: boolean; templateId: string | null };
function selectedModels(models: ConnectionModelInput[]): ConnectionModelInput[] {
  const seen = new Set<string>();
  const result: ConnectionModelInput[] = [];
  for (const item of models) {
    const name = item.name.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    result.push({ name, enabled: item.enabled, templateId: item.templateId });
  }
  if (result.length === 0) throw new Error("请至少选择一个模型");
  return result;
}
async function syncMany(ids: string[]): Promise<void> {
  for (const id of ids) await syncSnapshotIdentity(id);
}
async function configIdsFor(connectionIds: string[]): Promise<string[]> {
  if (connectionIds.length === 0) return [];
  const rows = await getDb().select({ id: checkConfigs.id }).from(checkConfigs).where(inArray(checkConfigs.connectionId, connectionIds));
  return rows.map((row) => row.id);
}
export async function upsertConnection(input: {
  id?: string; type: ProviderType; apiStyle: string; endpoint: string; requestQuery: string | null; apiKey: string;
  enabled: boolean; isMaintenance: boolean; groupName: string | null; subgroup: string | null; models: ConnectionModelInput[];
}): Promise<string> {
  const apiStyle = requireStyle(input.type, input.apiStyle);
  const endpoint = normalizeBaseURL(input.type, input.endpoint, apiStyle);
  const requestQuery = normalizeRequestQuery(input.requestQuery) ?? legacyRequestQuery(input.endpoint);
  const models = selectedModels(input.models);
  const groupName = input.groupName?.trim() || null;
  const subgroup = input.subgroup?.trim() || null;
  const apiKey = input.apiKey.trim();
  if (!input.id && !apiKey) throw new Error("新建连接需要 API key");
  const id = await getDb().transaction(async (tx) => {
    const templateIds = [...new Set(models.flatMap((model) => (model.templateId ? [model.templateId] : [])))];
    if (templateIds.length > 0) {
      const found = await tx.select({ id: checkRequestTemplates.id, type: checkRequestTemplates.type }).from(checkRequestTemplates).where(inArray(checkRequestTemplates.id, templateIds));
      const templateType = new Map(found.map((row) => [row.id, row.type]));
      for (const templateId of templateIds) {
        const foundType = templateType.get(templateId);
        if (!foundType) throw new Error("模板不存在");
        if (!typesMatch(input.type, input.type, foundType)) throw new Error("模板类型必须与连接类型一致");
      }
    }
    const db = tx as unknown as QueryDb;
    const wanted = new Map<string, { enabled: boolean; templateId: string | null }>();
    for (const model of models) wanted.set(await ensureModel(db, input.type, model.name), { enabled: model.enabled, templateId: model.templateId });
    const now = new Date();
    let connectionId = input.id;
    if (connectionId) {
      const existing = await tx.select().from(checkConnections).where(eq(checkConnections.id, connectionId)).limit(1);
      const current = existing[0];
      if (!current) throw new Error("连接不存在");
      await tx.update(checkConnections).set({
        type: input.type, apiStyle, endpoint, requestQuery, apiKey: apiKey || current.apiKey, enabled: input.enabled,
        isMaintenance: input.isMaintenance, groupName, subgroup, updatedAt: now,
      }).where(eq(checkConnections.id, connectionId));
    } else {
      const inserted = await tx.insert(checkConnections).values({
        type: input.type, apiStyle, endpoint, requestQuery, apiKey, enabled: input.enabled, isMaintenance: input.isMaintenance, groupName, subgroup, createdAt: now, updatedAt: now,
      }).returning({ id: checkConnections.id });
      connectionId = inserted[0]?.id;
    }
    if (!connectionId) throw new Error("保存连接失败");
    const existingConfigs = await tx.select({ id: checkConfigs.id, modelId: checkConfigs.modelId, enabled: checkConfigs.enabled, templateId: checkConfigs.templateId }).from(checkConfigs).where(eq(checkConfigs.connectionId, connectionId));
    const removeIds = existingConfigs.filter((row) => !wanted.has(row.modelId)).map((row) => row.id);
    if (removeIds.length > 0) await tx.delete(checkConfigs).where(inArray(checkConfigs.id, removeIds));
    for (const row of existingConfigs) {
      const next = wanted.get(row.modelId);
      if (!next || (next.enabled === row.enabled && next.templateId === row.templateId)) continue;
      await tx.update(checkConfigs).set({ enabled: next.enabled, templateId: next.templateId, updatedAt: now }).where(eq(checkConfigs.id, row.id));
    }
    const present = new Set(existingConfigs.map((row) => row.modelId));
    for (const [modelId, next] of wanted) {
      if (present.has(modelId)) continue;
      await tx.insert(checkConfigs).values({ connectionId, modelId, enabled: next.enabled, templateId: next.templateId, createdAt: now, updatedAt: now });
    }
    return connectionId;
  });
  await syncMany(await configIdsFor([id]));
  await bumpRevision();
  return id;
}
export async function batchUpdateConnections(input: {
  ids: string[]; endpoint?: string; requestQuery?: string | null; apiKey?: string; apiStyle?: string; groupName?: string | null; subgroup?: string | null;
}): Promise<void> {
  const ids = [...new Set(input.ids)];
  if (ids.length === 0) throw new Error("请选择连接");
  await getDb().transaction(async (tx) => {
    const rows = await tx.select().from(checkConnections).where(inArray(checkConnections.id, ids));
    if (rows.length !== ids.length) throw new Error("连接不存在");
    const now = new Date();
    for (const row of rows) {
      if (!isProviderType(row.type)) throw new Error("提供商类型无效");
      const style = requireStyle(row.type, input.apiStyle ?? row.apiStyle);
      const endpoint = input.endpoint !== undefined ? normalizeBaseURL(row.type, input.endpoint, style) : input.apiStyle !== undefined ? normalizeBaseURL(row.type, row.endpoint, style) : row.endpoint;
      await tx.update(checkConnections).set({
        endpoint, requestQuery: input.requestQuery !== undefined ? normalizeRequestQuery(input.requestQuery) : row.requestQuery, apiStyle: style,
        apiKey: input.apiKey ?? row.apiKey, groupName: input.groupName !== undefined ? input.groupName?.trim() || null : row.groupName,
        subgroup: input.subgroup !== undefined ? input.subgroup?.trim() || null : row.subgroup, updatedAt: now,
      }).where(eq(checkConnections.id, row.id));
    }
  });
  await syncMany(await configIdsFor(ids));
  await bumpRevision();
}
export async function batchDeleteConnections(ids: string[]): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) throw new Error("请选择连接");
  await getDb().delete(checkConnections).where(inArray(checkConnections.id, unique));
  await bumpRevision();
}
export async function batchSetConnectionsEnabled(ids: string[], enabled: boolean): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) throw new Error("请选择连接");
  await getDb().update(checkConnections).set({ enabled, updatedAt: new Date() }).where(inArray(checkConnections.id, unique));
  await syncMany(await configIdsFor(unique));
  await bumpRevision();
}
export async function deleteConnection(id: string): Promise<void> {
  await getDb().delete(checkConnections).where(eq(checkConnections.id, id));
  await bumpRevision();
}
export async function upsertGroup(input: { id?: string; groupName: string; websiteUrl: string | null; tags: string }): Promise<void> {
  const now = new Date();
  const values = { groupName: input.groupName, websiteUrl: input.websiteUrl, tags: input.tags, updatedAt: now };
  if (input.id) await getDb().update(groupInfo).set(values).where(eq(groupInfo.id, input.id));
  else await getDb().insert(groupInfo).values({ ...values, createdAt: now });
  await bumpRevision();
}
export async function deleteGroup(id: string): Promise<void> {
  await getDb().delete(groupInfo).where(eq(groupInfo.id, id));
  await bumpRevision();
}
export async function upsertNotification(input: { id?: string; message: string; isActive: boolean; level: "info" | "warning" | "error" }): Promise<void> {
  const values = { message: input.message, isActive: input.isActive, level: input.level };
  if (input.id) await getDb().update(systemNotifications).set(values).where(eq(systemNotifications.id, input.id));
  else await getDb().insert(systemNotifications).values(values);
  await bumpRevision();
}
export async function deleteNotification(id: string): Promise<void> {
  await getDb().delete(systemNotifications).where(eq(systemNotifications.id, id));
  await bumpRevision();
}
async function guardLastAdmin(tx: Pick<ReturnType<typeof getDb>, "select">, id: string) {
  // 按固定顺序锁住所有启用管理员，避免并发删除或停用时互相把对方算作剩余管理员。
  const active = await tx.select({ isTarget: eq(adminUsers.id, id) }).from(adminUsers).where(and(eq(adminUsers.role, "admin"), eq(adminUsers.isActive, true))).orderBy(adminUsers.id).for("update");
  if (active.length === 1 && active[0].isTarget) throw new Error("不能删除或停用最后一名启用的管理员");
}
export async function upsertAdminUser(input: { id?: string; email: string; role: Role; groupName: string | null; isActive: boolean }): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (input.role !== "admin") throw new Error("只能邀请管理员");
  const now = new Date();
  const groupName = input.groupName?.trim() || null;
  const values = { email, role: input.role, groupName, isActive: input.isActive, updatedAt: now };
  if (input.id) {
    const id = input.id;
    await getDb().transaction(async (tx) => {
      if (!input.isActive) await guardLastAdmin(tx, id);
      await tx.update(adminUsers).set(values).where(eq(adminUsers.id, id));
    });
  } else {
    await getDb().insert(adminUsers).values({ ...values, invitedAt: now, createdAt: now });
  }
  await bumpRevision();
}
export async function deleteAdminUser(id: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await guardLastAdmin(tx, id);
    await tx.delete(adminUsers).where(eq(adminUsers.id, id));
  });
  await bumpRevision();
}
function connectionKey(type: string, endpoint: string, apiKey: string): string { return `${type}\0${endpoint}\0${apiKey}`; }
export async function importConnectionBundle(rows: ConnectionBundleItem[]): Promise<void> {
  if (rows.length === 0) throw new Error("文件里没有连接");
  const touched: string[] = [];
  await getDb().transaction(async (tx) => {
    const templates = await tx.select({ id: checkRequestTemplates.id, name: checkRequestTemplates.name, type: checkRequestTemplates.type }).from(checkRequestTemplates);
    const templateById = new Map(templates.map((row) => [row.id, row]));
    const templateByName = new Map(templates.map((row) => [`${row.type}\0${row.name}`, row]));
    const connections = await tx.select().from(checkConnections);
    const byId = new Map(connections.map((row) => [row.id, row]));
    const byKey = new Map(connections.filter((row) => row.apiKey).map((row) => [connectionKey(row.type, row.endpoint, row.apiKey), row]));
    const claimed = new Set<string>();
    const db = tx as unknown as QueryDb;
    const now = new Date();
    for (const row of rows) {
      const keyed = row.apiKey ? byKey.get(connectionKey(row.type, row.endpoint, row.apiKey)) : undefined;
      const current = (row.id ? byId.get(row.id) : undefined) ?? keyed;
      if (row.id && keyed && current && keyed.id !== current.id) throw new Error("连接包里的 id 和地址密钥指向不同连接");
      if (current && claimed.has(current.id)) throw new Error("连接包里有重复的连接");
      const apiKey = row.apiKey || current?.apiKey || "";
      if (!apiKey) throw new Error("新建连接需要 API key");
      const wanted = new Map<string, { enabled: boolean; templateId: string | null }>();
      for (const model of row.models) {
        const named = model.templateName ? templateByName.get(`${row.type}\0${model.templateName}`) : undefined;
        const byTemplateId = model.templateId ? templateById.get(model.templateId) : undefined;
        const template = (byTemplateId && byTemplateId.type === row.type ? byTemplateId : undefined) ?? named;
        if ((model.templateId || model.templateName) && !template) throw new Error("模板不存在");
        wanted.set(await ensureModel(db, row.type, model.name), { enabled: model.enabled, templateId: template?.id ?? null });
      }
      let connectionId = current?.id;
      if (current && connectionId) {
        byKey.delete(connectionKey(current.type, current.endpoint, current.apiKey));
        await tx.update(checkConnections).set({
          type: row.type, apiStyle: row.apiStyle, endpoint: row.endpoint, requestQuery: row.requestQuery, apiKey, enabled: row.enabled,
          isMaintenance: row.isMaintenance, groupName: row.groupName, subgroup: row.subgroup, updatedAt: now,
        }).where(eq(checkConnections.id, connectionId));
      } else {
        const inserted = await tx.insert(checkConnections).values({
          ...(row.id ? { id: row.id } : {}), type: row.type, apiStyle: row.apiStyle, endpoint: row.endpoint, requestQuery: row.requestQuery,
          apiKey, enabled: row.enabled, isMaintenance: row.isMaintenance, groupName: row.groupName, subgroup: row.subgroup, createdAt: now, updatedAt: now,
        }).returning({ id: checkConnections.id });
        connectionId = inserted[0]?.id;
      }
      if (!connectionId) throw new Error("保存连接失败");
      claimed.add(connectionId);
      touched.push(connectionId);
      const existingConfigs = await tx.select({ id: checkConfigs.id, modelId: checkConfigs.modelId, enabled: checkConfigs.enabled, templateId: checkConfigs.templateId }).from(checkConfigs).where(eq(checkConfigs.connectionId, connectionId));
      const removeIds = existingConfigs.filter((item) => !wanted.has(item.modelId)).map((item) => item.id);
      if (removeIds.length > 0) await tx.delete(checkConfigs).where(inArray(checkConfigs.id, removeIds));
      for (const item of existingConfigs) {
        const next = wanted.get(item.modelId);
        if (!next || (next.enabled === item.enabled && next.templateId === item.templateId)) continue;
        await tx.update(checkConfigs).set({ enabled: next.enabled, templateId: next.templateId, updatedAt: now }).where(eq(checkConfigs.id, item.id));
      }
      const present = new Set(existingConfigs.map((item) => item.modelId));
      for (const [modelId, next] of wanted) {
        if (present.has(modelId)) continue;
        await tx.insert(checkConfigs).values({ connectionId, modelId, enabled: next.enabled, templateId: next.templateId, createdAt: now, updatedAt: now });
      }
      const saved = { id: connectionId, type: row.type, endpoint: row.endpoint, apiKey };
      byId.set(connectionId, { ...(current ?? saved), ...saved } as (typeof connections)[number]);
      byKey.set(connectionKey(row.type, row.endpoint, apiKey), byId.get(connectionId)!);
    }
  });
  await syncMany(await configIdsFor(touched));
  await bumpRevision();
}
export async function importGroupBundle(rows: GroupBundleItem[]): Promise<void> {
  if (rows.length === 0) throw new Error("文件里没有分组");
  await getDb().transaction(async (tx) => {
    const groups = await tx.select().from(groupInfo);
    const byId = new Map(groups.map((row) => [row.id, row]));
    const byName = new Map(groups.map((row) => [row.groupName, row]));
    const claimed = new Set<string>();
    const now = new Date();
    for (const row of rows) {
      const named = byName.get(row.groupName);
      const current = (row.id ? byId.get(row.id) : undefined) ?? named;
      if (row.id && named && current && named.id !== current.id) throw new Error("分组包里的 id 和名称指向不同分组");
      if (current && claimed.has(current.id)) throw new Error("分组包里有重复的分组");
      if (current) {
        await tx.update(groupInfo).set({ groupName: row.groupName, websiteUrl: row.websiteUrl, tags: row.tags, updatedAt: now }).where(eq(groupInfo.id, current.id));
        claimed.add(current.id);
        byName.set(row.groupName, { ...current, groupName: row.groupName, websiteUrl: row.websiteUrl, tags: row.tags, updatedAt: now });
      } else {
        const inserted = await tx.insert(groupInfo).values({ ...(row.id ? { id: row.id } : {}), groupName: row.groupName, websiteUrl: row.websiteUrl, tags: row.tags, createdAt: now, updatedAt: now }).returning();
        const created = inserted[0];
        if (!created) throw new Error("保存分组失败");
        claimed.add(created.id);
        byId.set(created.id, created);
        byName.set(created.groupName, created);
      }
    }
  });
  await bumpRevision();
}
export async function importNotificationBundle(rows: NotificationBundleItem[]): Promise<void> {
  if (rows.length === 0) throw new Error("文件里没有通知");
  await getDb().transaction(async (tx) => {
    const notices = await tx.select().from(systemNotifications);
    const byId = new Map(notices.map((row) => [row.id, row]));
    const claimed = new Set<string>();
    for (const row of rows) {
      const named = notices.find((item) => item.message === row.message && !claimed.has(item.id));
      const current = (row.id ? byId.get(row.id) : undefined) ?? named;
      if (row.id && named && current && named.id !== current.id) throw new Error("通知包里的 id 和内容指向不同通知");
      if (current && claimed.has(current.id)) throw new Error("通知包里有重复的通知");
      if (current) {
        await tx.update(systemNotifications).set({ message: row.message, isActive: row.isActive, level: row.level }).where(eq(systemNotifications.id, current.id));
        claimed.add(current.id);
      } else {
        const inserted = await tx.insert(systemNotifications).values({ ...(row.id ? { id: row.id } : {}), message: row.message, isActive: row.isActive, level: row.level }).returning();
        if (!inserted[0]) throw new Error("保存通知失败");
        byId.set(inserted[0].id, inserted[0]);
        notices.push(inserted[0]);
        claimed.add(inserted[0].id);
      }
    }
  });
  await bumpRevision();
}
export async function importUserBundle(rows: UserBundleItem[]): Promise<void> {
  if (rows.length === 0) throw new Error("文件里没有管理员");
  await getDb().transaction(async (tx) => {
    const users = await tx.select().from(adminUsers);
    const byId = new Map(users.map((row) => [row.id, row]));
    const byEmail = new Map(users.map((row) => [row.email, row]));
    const now = new Date();
    for (const row of rows) {
      const emailed = byEmail.get(row.email);
      const current = (row.id ? byId.get(row.id) : undefined) ?? emailed;
      if (row.id && emailed && current && emailed.id !== current.id) throw new Error("管理员包里的 id 和邮箱指向不同账号");
      if (current) {
        await tx.update(adminUsers).set({ email: row.email, role: "admin", groupName: null, isActive: row.isActive, updatedAt: now }).where(eq(adminUsers.id, current.id));
        const next = { ...current, email: row.email, role: "admin", isActive: row.isActive, updatedAt: now };
        byId.set(current.id, next);
        byEmail.set(row.email, next);
      } else {
        const inserted = await tx.insert(adminUsers).values({ ...(row.id ? { id: row.id } : {}), email: row.email, role: "admin", groupName: null, isActive: row.isActive, invitedAt: now, createdAt: now, updatedAt: now }).returning();
        const created = inserted[0];
        if (!created) throw new Error("保存管理员失败");
        byId.set(created.id, created);
        byEmail.set(created.email, created);
      }
    }
    const active = [...byId.values()].filter((row) => row.role === "admin" && row.isActive);
    if (active.length === 0) throw new Error("不能删除或停用最后一名启用的管理员");
  });
  await bumpRevision();
}
