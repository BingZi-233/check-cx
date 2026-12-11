import { asc, eq } from "drizzle-orm";
import type { ProviderType, ResolvedCheckTarget } from "@check-cx/domain";
import { isProviderType, mergeTemplate, typesMatch } from "@check-cx/domain";
import { getDb } from "./client.ts";
import {
  adminUsers,
  checkConfigs,
  checkModels,
  checkRequestTemplates,
  groupInfo,
  systemNotifications,
} from "./schema.ts";

export async function listCheckTargets(): Promise<ResolvedCheckTarget[]> {
  const rows = await getDb()
    .select({
      id: checkConfigs.id,
      name: checkConfigs.name,
      type: checkConfigs.type,
      endpoint: checkConfigs.endpoint,
      apiKey: checkConfigs.apiKey,
      groupName: checkConfigs.groupName,
      isMaintenance: checkConfigs.isMaintenance,
      enabled: checkConfigs.enabled,
      model: checkModels.model,
      modelType: checkModels.type,
      templateType: checkRequestTemplates.type,
      requestHeader: checkRequestTemplates.requestHeader,
      metadata: checkRequestTemplates.metadata,
    })
    .from(checkConfigs)
    .innerJoin(checkModels, eq(checkModels.id, checkConfigs.modelId))
    .leftJoin(checkRequestTemplates, eq(checkRequestTemplates.id, checkModels.templateId))
    .where(eq(checkConfigs.enabled, true))
    .orderBy(asc(checkConfigs.id));

  const targets: ResolvedCheckTarget[] = [];
  for (const row of rows) {
    if (!isProviderType(row.type) || !typesMatch(row.type, row.modelType, row.templateType)) continue;
    const merged = mergeTemplate(
      row.templateType
        ? {
            type: row.templateType as ProviderType,
            requestHeader: row.requestHeader,
            metadata: row.metadata,
          }
        : null,
    );
    targets.push({
      id: row.id,
      name: row.name,
      type: row.type,
      model: row.model,
      endpoint: row.endpoint,
      apiKey: row.apiKey,
      groupName: row.groupName,
      isMaintenance: row.isMaintenance,
      requestHeaders: merged.requestHeaders,
      metadata: merged.metadata,
    });
  }
  return targets;
}

export async function listTemplates() {
  return getDb().select().from(checkRequestTemplates).orderBy(asc(checkRequestTemplates.name));
}

export async function listModels() {
  return getDb().select().from(checkModels).orderBy(asc(checkModels.type), asc(checkModels.model));
}

export async function listConfigs() {
  return getDb().select().from(checkConfigs).orderBy(asc(checkConfigs.name));
}

export async function listGroups() {
  return getDb().select().from(groupInfo).orderBy(asc(groupInfo.groupName));
}

export async function listNotifications() {
  return getDb().select().from(systemNotifications).orderBy(asc(systemNotifications.createdAt));
}

export async function listActiveNotifications() {
  return getDb()
    .select()
    .from(systemNotifications)
    .where(eq(systemNotifications.isActive, true))
    .orderBy(asc(systemNotifications.createdAt));
}

export async function listAdminUsers() {
  return getDb().select().from(adminUsers).orderBy(asc(adminUsers.email));
}

export async function findAdminByEmail(email: string) {
  const rows = await getDb()
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.email, email.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

export async function bindAdminAuth(email: string, authUserId: string): Promise<void> {
  await getDb()
    .update(adminUsers)
    .set({ authUserId, activatedAt: new Date(), updatedAt: new Date() })
    .where(eq(adminUsers.email, email.toLowerCase()));
}

export { checkConfigs, checkModels, checkRequestTemplates, groupInfo, systemNotifications, adminUsers };
