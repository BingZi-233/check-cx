import { and, eq, inArray, isNull, or } from "drizzle-orm";
import {
  canonicalApiStyle,
  isApiStyleFor,
  isProviderType,
  normalizeBaseURL,
  typesMatch,
  type ApiStyle,
  type ProviderType,
  type Role,
  type TemplateBundleItem,
} from "@check-cx/domain";
import { getDb } from "./client.ts";
import { bumpRevision } from "./revision.ts";
import {
  adminUsers,
  checkConfigs,
  checkConnections,
  checkModels,
  checkRequestTemplates,
  groupInfo,
  systemNotifications,
} from "./schema.ts";
import { syncSnapshotIdentity } from "./snapshots.ts";

async function touch(): Promise<void> {
  await bumpRevision();
}

export async function upsertTemplate(input: {
  id?: string;
  name: string;
  type: string;
  requestHeader: Record<string, string> | null;
  metadata: Record<string, unknown> | null;
}): Promise<void> {
  if (!isProviderType(input.type)) throw new Error("提供商类型无效");
  const now = new Date();
  if (input.id) {
    await getDb()
      .update(checkRequestTemplates)
      .set({
        name: input.name,
        type: input.type,
        requestHeader: input.requestHeader,
        metadata: input.metadata,
        updatedAt: now,
      })
      .where(eq(checkRequestTemplates.id, input.id));
  } else {
    await getDb().insert(checkRequestTemplates).values({
      name: input.name,
      type: input.type,
      requestHeader: input.requestHeader,
      metadata: input.metadata,
      createdAt: now,
      updatedAt: now,
    });
  }
  await touch();
}

export async function deleteTemplate(id: string): Promise<void> {
  await getDb().delete(checkRequestTemplates).where(eq(checkRequestTemplates.id, id));
  await touch();
}

function catalogSlug(metadata: Record<string, unknown> | null): string {
  if (!metadata || typeof metadata.model !== "string") return "";
  return metadata.model.trim();
}

function mergeCatalogMetadata(
  current: Record<string, unknown> | null,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const metadata = { ...(current ?? {}), ...incoming };
  const currentReasoning = current?.reasoning;
  const incomingReasoning = incoming.reasoning;
  if (!Object.hasOwn(incoming, "reasoning")) {
    delete metadata.reasoning;
  } else if (isRecord(currentReasoning) && isRecord(incomingReasoning)) {
    metadata.reasoning = { ...currentReasoning, ...incomingReasoning };
  }
  return metadata;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

type TemplateWriter = Pick<ReturnType<typeof getDb>, "select" | "update">;

async function attachTemplate(
  db: TemplateWriter,
  templateId: string,
  type: string,
  modelNames: string[],
  now: Date,
): Promise<void> {
  const names = [...new Set(modelNames.map((name) => name.trim()).filter(Boolean))];
  if (names.length === 0) return;
  const models = await db
    .select({ id: checkModels.id })
    .from(checkModels)
    .where(and(eq(checkModels.type, type), inArray(checkModels.model, names)));
  const modelIds = models.map((row) => row.id);
  if (modelIds.length === 0) return;
  await db
    .update(checkConfigs)
    .set({ templateId, updatedAt: now })
    .where(
      and(
        inArray(checkConfigs.modelId, modelIds),
        or(isNull(checkConfigs.templateId), eq(checkConfigs.templateId, templateId)),
      ),
    );
}

function bundleModelNames(row: TemplateBundleItem): string[] {
  if (row.models !== undefined) return row.models;
  const slug = catalogSlug(row.metadata);
  return slug ? [slug] : [];
}

function mergeCatalogHeaders(
  current: Record<string, string> | null,
  incoming: Record<string, string> | null,
): Record<string, string> | null {
  if (!incoming) return current;
  return { ...(current ?? {}), ...incoming };
}

export async function importCatalogTemplates(
  rows: Array<{
    name: string;
    model: string;
    type?: string;
    requestHeader: Record<string, string> | null;
    metadata: Record<string, unknown>;
  }>,
): Promise<void> {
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
        await tx
          .update(checkRequestTemplates)
          .set({
            name: row.name,
            type: row.type ?? "openai",
            requestHeader: mergeCatalogHeaders(current?.requestHeader ?? null, row.requestHeader),
            metadata: mergeCatalogMetadata(current?.metadata ?? null, row.metadata),
            updatedAt: now,
          })
          .where(eq(checkRequestTemplates.id, templateId));
      } else {
        const inserted = await tx
          .insert(checkRequestTemplates)
          .values({
            name: row.name,
            type: row.type ?? "openai",
            requestHeader: row.requestHeader,
            metadata: row.metadata,
            createdAt: now,
            updatedAt: now,
          })
          .returning({ id: checkRequestTemplates.id });
        templateId = inserted[0]?.id;
        if (!templateId) throw new Error("创建模板失败");
        templateBySlug.set(row.model, {
          id: templateId,
          name: row.name,
          type: row.type ?? "openai",
          requestHeader: row.requestHeader,
          metadata: row.metadata,
          createdAt: now,
          updatedAt: now,
        });
      }
      await attachTemplate(tx, templateId, row.type ?? "openai", [row.model], now);
    }
  });
  await touch();
}

export async function importTemplateBundle(rows: TemplateBundleItem[]): Promise<void> {
  if (rows.length === 0) throw new Error("文件里没有模板");
  for (const row of rows) {
    if (!isProviderType(row.type)) throw new Error("提供商类型无效");
  }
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
      const current =
        (row.id ? byId.get(row.id) : undefined) ??
        (slug ? bySlug.get(`${row.type}\0${slug}`) : undefined) ??
        byName.get(`${row.type}\0${row.name}`);
      if (current && claimed.has(current.id)) throw new Error("模板包里有重复的模板");

      let templateId = current?.id;
      if (current && templateId) {
        forget(current);
        await tx
          .update(checkRequestTemplates)
          .set({
            name: row.name,
            type: row.type,
            requestHeader: row.requestHeader,
            metadata: row.metadata,
            updatedAt: now,
          })
          .where(eq(checkRequestTemplates.id, templateId));
        remember({
          ...current,
          name: row.name,
          type: row.type,
          requestHeader: row.requestHeader,
          metadata: row.metadata,
          updatedAt: now,
        });
        claimed.add(templateId);
      } else {
        const inserted = await tx
          .insert(checkRequestTemplates)
          .values({
            name: row.name,
            type: row.type,
            requestHeader: row.requestHeader,
            metadata: row.metadata,
            createdAt: now,
            updatedAt: now,
          })
          .returning({ id: checkRequestTemplates.id });
        templateId = inserted[0]?.id;
        if (!templateId) throw new Error("创建模板失败");
        remember({
          id: templateId,
          name: row.name,
          type: row.type,
          requestHeader: row.requestHeader,
          metadata: row.metadata,
          createdAt: now,
          updatedAt: now,
        });
        claimed.add(templateId);
      }

      await attachTemplate(tx, templateId, row.type, bundleModelNames(row), now);
    }
  });
  await touch();
}

type QueryDb = Pick<ReturnType<typeof getDb>, "select" | "insert">;

async function ensureModel(db: QueryDb, type: ProviderType, model: string): Promise<string> {
  const name = model.trim();
  if (!name) throw new Error("模型名不能为空");
  const found = await db
    .select({ id: checkModels.id })
    .from(checkModels)
    .where(and(eq(checkModels.type, type), eq(checkModels.model, name)))
    .limit(1);
  if (found[0]) return found[0].id;
  const now = new Date();
  const inserted = await db
    .insert(checkModels)
    .values({ type, model: name, createdAt: now, updatedAt: now })
    .onConflictDoNothing({ target: [checkModels.type, checkModels.model] })
    .returning({ id: checkModels.id });
  if (inserted[0]?.id) return inserted[0].id;
  const again = await db
    .select({ id: checkModels.id })
    .from(checkModels)
    .where(and(eq(checkModels.type, type), eq(checkModels.model, name)))
    .limit(1);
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
  const rows = await getDb()
    .select({ id: checkConfigs.id })
    .from(checkConfigs)
    .where(inArray(checkConfigs.connectionId, connectionIds));
  return rows.map((row) => row.id);
}

export async function upsertConnection(input: {
  id?: string;
  name: string;
  type: ProviderType;
  apiStyle: string;
  endpoint: string;
  apiKey: string;
  enabled: boolean;
  isMaintenance: boolean;
  groupName: string | null;
  subgroup: string | null;
  models: ConnectionModelInput[];
}): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error("名称不能为空");
  const apiStyle = requireStyle(input.type, input.apiStyle);
  const endpoint = normalizeBaseURL(input.type, input.endpoint, apiStyle);
  const models = selectedModels(input.models);
  const groupName = input.groupName?.trim() || null;
  const subgroup = input.subgroup?.trim() || null;
  const apiKey = input.apiKey.trim();
  if (!input.id && !apiKey) throw new Error("新建连接需要 API key");
  const id = await getDb().transaction(async (tx) => {
    const templateIds = [...new Set(models.flatMap((model) => (model.templateId ? [model.templateId] : [])))];
    if (templateIds.length > 0) {
      const found = await tx
        .select({ id: checkRequestTemplates.id, type: checkRequestTemplates.type })
        .from(checkRequestTemplates)
        .where(inArray(checkRequestTemplates.id, templateIds));
      const templateType = new Map(found.map((row) => [row.id, row.type]));
      for (const templateId of templateIds) {
        const foundType = templateType.get(templateId);
        if (!foundType) throw new Error("模板不存在");
        if (!typesMatch(input.type, input.type, foundType)) throw new Error("模板类型必须与连接类型一致");
      }
    }
    const db = tx as unknown as QueryDb;
    const wanted = new Map<string, { enabled: boolean; templateId: string | null }>();
    for (const model of models) {
      wanted.set(await ensureModel(db, input.type, model.name), {
        enabled: model.enabled,
        templateId: model.templateId,
      });
    }
    const now = new Date();
    let connectionId = input.id;
    if (connectionId) {
      const existing = await tx.select().from(checkConnections).where(eq(checkConnections.id, connectionId)).limit(1);
      const current = existing[0];
      if (!current) throw new Error("连接不存在");
      await tx
        .update(checkConnections)
        .set({
          name,
          type: input.type,
          apiStyle,
          endpoint,
          apiKey: apiKey || current.apiKey,
          enabled: input.enabled,
          isMaintenance: input.isMaintenance,
          groupName,
          subgroup,
          updatedAt: now,
        })
        .where(eq(checkConnections.id, connectionId));
    } else {
      const inserted = await tx
        .insert(checkConnections)
        .values({
          name,
          type: input.type,
          apiStyle,
          endpoint,
          apiKey,
          enabled: input.enabled,
          isMaintenance: input.isMaintenance,
          groupName,
          subgroup,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: checkConnections.id });
      connectionId = inserted[0]?.id;
    }
    if (!connectionId) throw new Error("保存连接失败");
    const existingConfigs = await tx
      .select({
        id: checkConfigs.id,
        modelId: checkConfigs.modelId,
        enabled: checkConfigs.enabled,
        templateId: checkConfigs.templateId,
      })
      .from(checkConfigs)
      .where(eq(checkConfigs.connectionId, connectionId));
    const removeIds = existingConfigs.filter((row) => !wanted.has(row.modelId)).map((row) => row.id);
    if (removeIds.length > 0) await tx.delete(checkConfigs).where(inArray(checkConfigs.id, removeIds));
    for (const row of existingConfigs) {
      const next = wanted.get(row.modelId);
      if (!next || (next.enabled === row.enabled && next.templateId === row.templateId)) continue;
      await tx
        .update(checkConfigs)
        .set({ enabled: next.enabled, templateId: next.templateId, updatedAt: now })
        .where(eq(checkConfigs.id, row.id));
    }
    const present = new Set(existingConfigs.map((row) => row.modelId));
    for (const [modelId, next] of wanted) {
      if (present.has(modelId)) continue;
      await tx.insert(checkConfigs).values({
        connectionId,
        modelId,
        enabled: next.enabled,
        templateId: next.templateId,
        createdAt: now,
        updatedAt: now,
      });
    }
    return connectionId;
  });
  await syncMany(await configIdsFor([id]));
  await touch();
  return id;
}

export async function batchUpdateConnections(input: {
  ids: string[];
  endpoint?: string;
  apiKey?: string;
  apiStyle?: string;
  groupName?: string | null;
  subgroup?: string | null;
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
      const endpoint = input.endpoint !== undefined
        ? normalizeBaseURL(row.type, input.endpoint, style)
        : input.apiStyle !== undefined
          ? normalizeBaseURL(row.type, row.endpoint, style)
          : row.endpoint;
      await tx
        .update(checkConnections)
        .set({
          endpoint,
          apiStyle: style,
          apiKey: input.apiKey ?? row.apiKey,
          groupName: input.groupName !== undefined ? input.groupName?.trim() || null : row.groupName,
          subgroup: input.subgroup !== undefined ? input.subgroup?.trim() || null : row.subgroup,
          updatedAt: now,
        })
        .where(eq(checkConnections.id, row.id));
    }
  });
  await syncMany(await configIdsFor(ids));
  await touch();
}

export async function batchDeleteConnections(ids: string[]): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) throw new Error("请选择连接");
  await getDb().delete(checkConnections).where(inArray(checkConnections.id, unique));
  await touch();
}

export async function batchSetConnectionsEnabled(ids: string[], enabled: boolean): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) throw new Error("请选择连接");
  const now = new Date();
  await getDb().update(checkConnections).set({ enabled, updatedAt: now }).where(inArray(checkConnections.id, unique));
  await syncMany(await configIdsFor(unique));
  await touch();
}

export async function deleteConnection(id: string): Promise<void> {
  await getDb().delete(checkConnections).where(eq(checkConnections.id, id));
  await touch();
}

export async function upsertGroup(input: {
  id?: string;
  groupName: string;
  websiteUrl: string | null;
  tags: string;
}): Promise<void> {
  const now = new Date();
  if (input.id) {
    await getDb()
      .update(groupInfo)
      .set({ groupName: input.groupName, websiteUrl: input.websiteUrl, tags: input.tags, updatedAt: now })
      .where(eq(groupInfo.id, input.id));
  } else {
    await getDb().insert(groupInfo).values({
      groupName: input.groupName,
      websiteUrl: input.websiteUrl,
      tags: input.tags,
      createdAt: now,
      updatedAt: now,
    });
  }
  await touch();
}

export async function deleteGroup(id: string): Promise<void> {
  await getDb().delete(groupInfo).where(eq(groupInfo.id, id));
  await touch();
}

export async function upsertNotification(input: {
  id?: string;
  message: string;
  isActive: boolean;
  level: "info" | "warning" | "error";
}): Promise<void> {
  if (input.id) {
    await getDb()
      .update(systemNotifications)
      .set({ message: input.message, isActive: input.isActive, level: input.level })
      .where(eq(systemNotifications.id, input.id));
  } else {
    await getDb().insert(systemNotifications).values({
      message: input.message,
      isActive: input.isActive,
      level: input.level,
    });
  }
  await touch();
}

export async function deleteNotification(id: string): Promise<void> {
  await getDb().delete(systemNotifications).where(eq(systemNotifications.id, id));
  await touch();
}

export async function upsertAdminUser(input: {
  id?: string;
  email: string;
  role: Role;
  groupName: string | null;
  isActive: boolean;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (input.role !== "admin") throw new Error("只能邀请管理员");
  const now = new Date();
  const groupName = input.groupName?.trim() || null;
  if (input.id) {
    await getDb()
      .update(adminUsers)
      .set({ email, role: input.role, groupName, isActive: input.isActive, updatedAt: now })
      .where(eq(adminUsers.id, input.id));
  } else {
    await getDb().insert(adminUsers).values({
      email,
      role: input.role,
      groupName,
      isActive: input.isActive,
      invitedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }
  await touch();
}

export async function deleteAdminUser(id: string): Promise<void> {
  await getDb().delete(adminUsers).where(and(eq(adminUsers.id, id)));
  await touch();
}
