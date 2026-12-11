import { and, eq } from "drizzle-orm";
import type { ProviderType, Role } from "@check-cx/domain";
import { isProviderType, typesMatch } from "@check-cx/domain";
import { getDb } from "./client.ts";
import { bumpRevision } from "./revision.ts";
import {
  adminUsers,
  checkConfigs,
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

export async function upsertConfig(input: {
  id?: string;
  name: string;
  type: ProviderType;
  modelId: string;
  endpoint: string;
  apiKey: string;
  enabled: boolean;
  isMaintenance: boolean;
  groupName: string | null;
}): Promise<string> {
  const models = await getDb().select().from(checkModels).where(eq(checkModels.id, input.modelId)).limit(1);
  const model = models[0];
  if (!model || !typesMatch(input.type, model.type)) throw new Error("配置类型必须与模型类型一致");
  const now = new Date();
  let id = input.id;
  if (id) {
    const existing = await getDb().select().from(checkConfigs).where(eq(checkConfigs.id, id)).limit(1);
    await getDb()
      .update(checkConfigs)
      .set({
        name: input.name,
        type: input.type,
        modelId: input.modelId,
        endpoint: input.endpoint,
        apiKey: input.apiKey || existing[0]?.apiKey || "",
        enabled: input.enabled,
        isMaintenance: input.isMaintenance,
        groupName: input.groupName,
        updatedAt: now,
      })
      .where(eq(checkConfigs.id, id));
  } else {
    if (!input.apiKey) throw new Error("新建配置需要 API key");
    const inserted = await getDb()
      .insert(checkConfigs)
      .values({
        name: input.name,
        type: input.type,
        modelId: input.modelId,
        endpoint: input.endpoint,
        apiKey: input.apiKey,
        enabled: input.enabled,
        isMaintenance: input.isMaintenance,
        groupName: input.groupName,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: checkConfigs.id });
    id = inserted[0]?.id;
  }
  if (!id) throw new Error("保存配置失败");
  await syncSnapshotIdentity(id);
  await touch();
  return id;
}

export async function deleteConfig(id: string): Promise<void> {
  await getDb().delete(checkConfigs).where(eq(checkConfigs.id, id));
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
