import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  availabilityPct,
  emptyAvailability,
  emptyStatistics,
  monitoredModelName,
  type AvailabilityStat,
  type IntelligenceStat,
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
  endpoint: string;
  enabled: boolean;
  isMaintenance: boolean;
  latest: TimelinePoint | null;
  timeline: TimelinePoint[];
  statistics: ProviderStatistics;
  availability: AvailabilityStat[];
  intelligence: IntelligenceStat | null;
  updatedAt: Date;
}

const boardColumns = {
  configId: checkSnapshots.configId,
  name: checkSnapshots.name,
  type: checkSnapshots.type,
  model: checkSnapshots.model,
  groupName: checkSnapshots.groupName,
  endpoint: checkSnapshots.endpoint,
  enabled: checkSnapshots.enabled,
  isMaintenance: checkSnapshots.isMaintenance,
  latest: checkSnapshots.latest,
  statistics: checkSnapshots.statistics,
  availability: checkSnapshots.availability,
  intelligence: checkSnapshots.intelligence,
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
  const groupFilter = groupName ? eq(checkSnapshots.groupName, groupName) : isNull(checkSnapshots.groupName);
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
          endpoint: update.endpoint,
          enabled: true,
          isMaintenance: false,
          latest: update.latest,
          timeline: update.timeline,
          statistics: update.statistics,
          availability: emptyAvailability(),
          intelligence: null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: checkSnapshots.configId,
          set: {
            name: update.name,
            type: update.type,
            model: update.model,
            groupName: update.groupName,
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
    intelligence: IntelligenceStat | null;
  }>,
): Promise<void> {
  const db = getDb();
  for (const row of rows) {
    await db
      .update(checkSnapshots)
      .set({
        availability: row.availability,
        intelligence: row.intelligence,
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
      endpoint: row.endpoint,
      enabled,
      isMaintenance: row.isMaintenance,
      latest: null,
      timeline: [],
      statistics: emptyStatistics(),
      availability: emptyAvailability(),
      intelligence: null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: checkSnapshots.configId,
      set: {
        name,
        type: row.type,
        model: row.model,
        groupName: row.groupName,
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
