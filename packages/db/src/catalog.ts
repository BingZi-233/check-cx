import { and, asc, eq, isNotNull } from "drizzle-orm";
import type { ProviderType, ResolvedCheckTarget } from "@check-cx/domain";
import { isApiStyleFor, isProviderType, mergeTemplate, monitoredModelName, typesMatch } from "@check-cx/domain";
import { getDb } from "./client.ts";
import {
  adminUsers,
  checkConfigs,
  checkConnections,
  checkModels,
  checkRequestTemplates,
  groupInfo,
  systemNotifications,
} from "./schema.ts";

export async function listCheckTargets(): Promise<ResolvedCheckTarget[]> {
  const rows = await getDb()
    .select({
      id: checkConfigs.id,
      type: checkConnections.type,
      endpoint: checkConnections.endpoint,
      requestQuery: checkConnections.requestQuery,
      apiStyle: checkConnections.apiStyle,
      apiKey: checkConnections.apiKey,
      groupName: checkConnections.groupName,
      subgroup: checkConnections.subgroup,
      isMaintenance: checkConnections.isMaintenance,
      model: checkModels.model,
      modelType: checkModels.type,
      templateType: checkRequestTemplates.type,
      requestHeader: checkRequestTemplates.requestHeader,
      metadata: checkRequestTemplates.metadata,
    })
    .from(checkConfigs)
    .innerJoin(checkConnections, eq(checkConnections.id, checkConfigs.connectionId))
    .innerJoin(checkModels, eq(checkModels.id, checkConfigs.modelId))
    .leftJoin(checkRequestTemplates, eq(checkRequestTemplates.id, checkConfigs.templateId))
    .where(and(eq(checkConnections.enabled, true), eq(checkConfigs.enabled, true)))
    .orderBy(asc(checkConfigs.id));

  const targets: ResolvedCheckTarget[] = [];
  for (const row of rows) {
    if (!isProviderType(row.type) || !isApiStyleFor(row.type, row.apiStyle) || !typesMatch(row.type, row.modelType, row.templateType)) {
      continue;
    }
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
      name: monitoredModelName(row.subgroup?.trim() || row.groupName?.trim() || "", row.model),
      type: row.type,
      model: row.model,
      endpoint: row.endpoint,
      requestQuery: row.requestQuery,
      apiStyle: row.apiStyle,
      apiKey: row.apiKey,
      groupName: row.groupName,
      subgroup: row.subgroup,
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

export async function listTemplateModelNames(): Promise<{ templateId: string; model: string }[]> {
  const rows = await getDb()
    .select({ templateId: checkConfigs.templateId, model: checkModels.model })
    .from(checkConfigs)
    .innerJoin(checkModels, eq(checkModels.id, checkConfigs.modelId))
    .where(isNotNull(checkConfigs.templateId));
  return rows.flatMap((row) => (row.templateId ? [{ templateId: row.templateId, model: row.model }] : []));
}

export async function findConnectionById(id: string) {
  const rows = await getDb().select().from(checkConnections).where(eq(checkConnections.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function listConnections() {
  const db = getDb();
  const [connections, models] = await Promise.all([
    db.select().from(checkConnections).orderBy(asc(checkConnections.groupName), asc(checkConnections.subgroup), asc(checkConnections.id)),
    db
      .select({
        id: checkConfigs.id,
        connectionId: checkConfigs.connectionId,
        modelId: checkConfigs.modelId,
        enabled: checkConfigs.enabled,
        model: checkModels.model,
        templateId: checkConfigs.templateId,
      })
      .from(checkConfigs)
      .innerJoin(checkModels, eq(checkModels.id, checkConfigs.modelId))
      .orderBy(asc(checkModels.model)),
  ]);
  const grouped = new Map<string, typeof models>();
  for (const model of models) {
    const list = grouped.get(model.connectionId) ?? [];
    list.push(model);
    grouped.set(model.connectionId, list);
  }
  return connections.map((connection) => ({
    ...connection,
    models: grouped.get(connection.id) ?? [],
  }));
}

export async function listConnectionGroupNames() {
  const rows = await getDb().selectDistinct({ groupName: checkConnections.groupName }).from(checkConnections);
  return new Set(rows.map(({ groupName }) => groupName?.trim() ?? "").filter(Boolean));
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

export { checkConfigs, checkConnections, checkModels, checkRequestTemplates, groupInfo, systemNotifications, adminUsers };
