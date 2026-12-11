export { getDb, getSql } from "./client.ts";
export { migrate } from "./migrate.ts";
export { dropExpiredPartitions, ensureMonthPartition, ensureMonthRange } from "./partitions.ts";
export { getRuntimeSettings, saveRuntimeSettings } from "./settings.ts";
export type { RuntimeSettings } from "./settings.ts";
export { bumpRevision, readRevision } from "./revision.ts";
export {
  bindAdminAuth,
  findAdminByEmail,
  listActiveNotifications,
  listAdminUsers,
  listCheckTargets,
  listConfigs,
  listGroups,
  listModels,
  listNotifications,
  listTemplates,
} from "./catalog.ts";
export { insertChallenges, insertHistory, loadAvailabilityCounts, loadIntelligenceBuckets } from "./history.ts";
export type { AvailabilityCount, ChallengeInsert, HistoryInsert, IntelligenceBucket } from "./history.ts";
export {
  availabilityFromCounts,
  listBoardSnapshots,
  listGroupTimeline,
  listStatusSnapshots,
  readTimelines,
  saveAggregateMetrics,
  saveRoundSnapshots,
  syncSnapshotIdentity,
} from "./snapshots.ts";
export {
  deleteAdminUser,
  deleteConfig,
  deleteGroup,
  deleteModel,
  deleteNotification,
  deleteTemplate,
  upsertAdminUser,
  upsertConfig,
  upsertGroup,
  upsertModel,
  upsertNotification,
  upsertTemplate,
} from "./writes.ts";
export { listOfficialStatuses, saveOfficialStatus } from "./official.ts";
export { authAccount, authSession, authUser, authVerification } from "./schema.ts";
