import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  availabilityPct,
  emptyAvailability,
  emptyStatistics,
  monitoredModelName,
  type AvailabilityStat,
  type ProviderStatistics,
  type TimelinePoint,
} from "@check-cx/domain";
import { getDb } from "./client.ts";
import { checkConfigs, checkConnections, checkModels, checkSnapshots } from "./schema.ts";

export interface SnapshotRow {
  configId: string;
  name: string;
  type: string;
  model: string;
  groupName: string | null;
  subgroup: string | null;
  endpoint: string;
  enabled: boolean;
  isMaintenance: boolean;
  latest: TimelinePoint | null;
  timeline: TimelinePoint[];
  statistics: ProviderStatistics;
  availability: AvailabilityStat[];
  updatedAt: Date;
}

const boardColumns = {
  configId: checkSnapshots.configId,
  name: checkSnapshots.name,
  type: checkSnapshots.type,
  model: checkSnapshots.model,
  groupName: checkSnapshots.groupName,
  subgroup: checkSnapshots.subgroup,
  endpoint: checkSnapshots.endpoint,
  enabled: checkSnapshots.enabled,
  isMaintenance: checkSnapshots.isMaintenance,
  latest: checkSnapshots.latest,
  statistics: checkSnapshots.statistics,
  availability: checkSnapshots.availability,
  updatedAt: checkSnapshots.updatedAt,
};

export async function listBoardSnapshots() {
  return getDb()
    .select(boardColumns)
    .from(checkSnapshots)
    .where(eq(checkSnapshots.enabled, true))
    .orderBy(asc(checkSnapshots.configId));
}

export async function listGroupTimeline(groupName: string | null) {
  const whitespace = " \t\n\r\v\f\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
  const groupFilter = sql`btrim(coalesce(${checkSnapshots.groupName}, ''), ${whitespace}) = ${groupName?.trim() ?? ""}`;
  return getDb()
    .select({
      ...boardColumns,
      timeline: checkSnapshots.timeline,
    })
    .from(checkSnapshots)
    .where(and(groupFilter, eq(checkSnapshots.enabled, true)))
    .orderBy(asc(checkSnapshots.name));
}

export async function listStatusSnapshots() {
  return getDb()
    .select({
      ...boardColumns,
      timeline: checkSnapshots.timeline,
    })
    .from(checkSnapshots)
    .where(eq(checkSnapshots.enabled, true))
    .orderBy(asc(checkSnapshots.configId));
}

export async function readTimelines(configIds: string[]): Promise<Map<string, TimelinePoint[]>> {
  if (configIds.length === 0) return new Map();
  const rows = await getDb()
    .select({ configId: checkSnapshots.configId, timeline: checkSnapshots.timeline })
    .from(checkSnapshots)
    .where(inArray(checkSnapshots.configId, configIds));
  return new Map(rows.map((row) => [row.configId, row.timeline ?? []]));
}

export async function saveRoundSnapshots(
  updates: Array<{
    configId: string;
    name: string;
    type: string;
    model: string;
    groupName: string | null;
    subgroup: string | null;
    endpoint: string;
    latest: TimelinePoint;
    timeline: TimelinePoint[];
    statistics: ProviderStatistics;
  }>,
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    for (const update of updates) {
      await tx
        .insert(checkSnapshots)
        .values({
          configId: update.configId,
          name: update.name,
          type: update.type,
          model: update.model,
          groupName: update.groupName,
          subgroup: update.subgroup,
          endpoint: update.endpoint,
          enabled: true,
          isMaintenance: false,
          latest: update.latest,
          timeline: update.timeline,
          statistics: update.statistics,
          availability: emptyAvailability(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: checkSnapshots.configId,
          set: {
            name: update.name,
            type: update.type,
            model: update.model,
            endpoint: update.endpoint,
            latest: update.latest,
            timeline: update.timeline,
            statistics: update.statistics,
            updatedAt: new Date(),
          },
        });
    }
  });
}

export async function saveAggregateMetrics(
  rows: Array<{
    configId: string;
    availability: AvailabilityStat[];
  }>,
): Promise<void> {
  const db = getDb();
  for (const row of rows) {
    await db
      .update(checkSnapshots)
      .set({
        availability: row.availability,
        updatedAt: new Date(),
      })
      .where(eq(checkSnapshots.configId, row.configId));
  }
}

export async function syncSnapshotIdentity(configId: string): Promise<void> {
  const rows = await getDb()
    .select({
      id: checkConfigs.id,
      configEnabled: checkConfigs.enabled,
      connectionName: checkConnections.name,
      type: checkConnections.type,
      endpoint: checkConnections.endpoint,
      connectionEnabled: checkConnections.enabled,
      isMaintenance: checkConnections.isMaintenance,
      groupName: checkConnections.groupName,
      subgroup: checkConnections.subgroup,
      model: checkModels.model,
    })
    .from(checkConfigs)
    .innerJoin(checkConnections, eq(checkConnections.id, checkConfigs.connectionId))
    .innerJoin(checkModels, eq(checkModels.id, checkConfigs.modelId))
    .where(eq(checkConfigs.id, configId))
    .limit(1);
  const row = rows[0];
  if (!row) return;
  const name = monitoredModelName(row.connectionName, row.model);
  const enabled = row.connectionEnabled && row.configEnabled;
  await getDb()
    .insert(checkSnapshots)
    .values({
      configId: row.id,
      name,
      type: row.type,
      model: row.model,
      groupName: row.groupName,
      subgroup: row.subgroup,
      endpoint: row.endpoint,
      enabled,
      isMaintenance: row.isMaintenance,
      latest: null,
      timeline: [],
      statistics: emptyStatistics(),
      availability: emptyAvailability(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: checkSnapshots.configId,
      set: {
        name,
        type: row.type,
        model: row.model,
        groupName: row.groupName,
        subgroup: row.subgroup,
        endpoint: row.endpoint,
        enabled,
        isMaintenance: row.isMaintenance,
        updatedAt: new Date(),
      },
    });
}

export function availabilityFromCounts(counts: {
  total7: number;
  operational7: number;
  total15: number;
  operational15: number;
  total30: number;
  operational30: number;
}): AvailabilityStat[] {
  return [
    { period: "7d", totalChecks: counts.total7, operationalCount: counts.operational7, availabilityPct: availabilityPct(counts.operational7, counts.total7) },
    { period: "15d", totalChecks: counts.total15, operationalCount: counts.operational15, availabilityPct: availabilityPct(counts.operational15, counts.total15) },
    { period: "30d", totalChecks: counts.total30, operationalCount: counts.operational30, availabilityPct: availabilityPct(counts.operational30, counts.total30) },
  ];
}
