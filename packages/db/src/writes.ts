import { and, eq, inArray } from "drizzle-orm";
import { isApiStyleFor, isProviderType, normalizeBaseURL, typesMatch, type ApiStyle, type ProviderType, type Role } from "@check-cx/domain";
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

export async function upsertModel(input: {
  id?: string;
  type: string;
  model: string;
  templateId: string | null;
}): Promise<void> {
  if (!isProviderType(input.type)) throw new Error("提供商类型无效");
  if (input.templateId) {
    const templates = await getDb()
      .select()
      .from(checkRequestTemplates)
      .where(eq(checkRequestTemplates.id, input.templateId))
      .limit(1);
    const template = templates[0];
    if (!template || !typesMatch(input.type, input.type, template.type)) {
      throw new Error("模板类型必须与模型类型一致");
    }
  }
  const now = new Date();
  if (input.id) {
    await getDb()
      .update(checkModels)
      .set({ type: input.type, model: input.model, templateId: input.templateId, updatedAt: now })
      .where(eq(checkModels.id, input.id));
  } else {
    await getDb().insert(checkModels).values({
      type: input.type,
      model: input.model,
      templateId: input.templateId,
      createdAt: now,
      updatedAt: now,
    });
  }
  await touch();
}

export async function deleteModel(id: string): Promise<void> {
  await getDb().delete(checkModels).where(eq(checkModels.id, id));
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
    .values({ type, model: name, templateId: null, createdAt: now, updatedAt: now })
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
  if (!isApiStyleFor(type, style)) throw new Error("接口与提供商类型不匹配");
  return style;
}

export type ConnectionModelInput = { name: string; enabled: boolean };

function selectedModels(models: ConnectionModelInput[]): ConnectionModelInput[] {
  const seen = new Set<string>();
  const result: ConnectionModelInput[] = [];
  for (const item of models) {
    const name = item.name.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    result.push({ name, enabled: item.enabled });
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
  models: ConnectionModelInput[];
}): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error("名称不能为空");
  const apiStyle = requireStyle(input.type, input.apiStyle);
  const endpoint = normalizeBaseURL(input.type, input.endpoint, apiStyle);
  const models = selectedModels(input.models);
  const groupName = input.groupName?.trim() || null;
  const apiKey = input.apiKey.trim();
  if (!input.id && !apiKey) throw new Error("新建连接需要 API key");
  const id = await getDb().transaction(async (tx) => {
    const db = tx as unknown as QueryDb;
    const wanted = new Map<string, boolean>();
    for (const model of models) wanted.set(await ensureModel(db, input.type, model.name), model.enabled);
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
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: checkConnections.id });
      connectionId = inserted[0]?.id;
    }
    if (!connectionId) throw new Error("保存连接失败");
    const existingConfigs = await tx
      .select({ id: checkConfigs.id, modelId: checkConfigs.modelId, enabled: checkConfigs.enabled })
      .from(checkConfigs)
      .where(eq(checkConfigs.connectionId, connectionId));
    const removeIds = existingConfigs.filter((row) => !wanted.has(row.modelId)).map((row) => row.id);
    if (removeIds.length > 0) await tx.delete(checkConfigs).where(inArray(checkConfigs.id, removeIds));
    for (const row of existingConfigs) {
      const enabled = wanted.get(row.modelId);
      if (enabled === undefined || enabled === row.enabled) continue;
      await tx.update(checkConfigs).set({ enabled, updatedAt: now }).where(eq(checkConfigs.id, row.id));
    }
    const present = new Set(existingConfigs.map((row) => row.modelId));
    for (const [modelId, enabled] of wanted) {
      if (present.has(modelId)) continue;
      await tx.insert(checkConfigs).values({
        connectionId,
        modelId,
        enabled,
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
          groupName: input.groupName !== undefined ? input.groupName : row.groupName,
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
  if (input.role === "member" && !input.groupName?.trim()) throw new Error("成员必须指定分组");
  const now = new Date();
  const groupName = input.role === "admin" ? input.groupName : input.groupName;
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
