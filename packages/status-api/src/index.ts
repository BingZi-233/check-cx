import { getRuntimeSettings, listStatusSnapshots, readRevision } from "@check-cx/db";
import {
  pollIntervalLabel,
  presentPoint,
  summarizeProviders,
  type ProviderStatus,
  type StatusResponse,
} from "@check-cx/domain";

interface CacheEntry {
  body: string;
  etag: string;
}

let readingRevision: Promise<string> | undefined;
let snapshot: { revision: string; data: ReturnType<typeof readSnapshot> } | undefined;

function etagOf(body: string): string {
  let hash = 5381;
  for (let index = 0; index < body.length; index += 1) {
    hash = ((hash << 5) + hash) ^ body.charCodeAt(index);
  }
  return `"${(hash >>> 0).toString(16)}"`;
}

async function readSnapshot() {
  const [rows, settings] = await Promise.all([listStatusSnapshots(), getRuntimeSettings()]);
  const providers: ProviderStatus[] = rows.map((row) => ({
    id: row.configId,
    name: row.name,
    type: row.type,
    model: row.model,
    group: row.groupName,
    endpoint: row.endpoint,
    latest: row.latest ? presentPoint(row.latest, row.isMaintenance) : null,
    statistics: row.statistics,
    timeline: (row.timeline ?? []).map((point) => presentPoint(point, row.isMaintenance)),
  }));
  return { providers, pollIntervalSeconds: settings.pollIntervalSeconds, cache: new Map<string, CacheEntry>() };
}

async function currentSnapshot() {
  readingRevision ??= readRevision().finally(() => {
    readingRevision = undefined;
  });
  const revision = await readingRevision;
  if (snapshot?.revision !== revision) {
    // 不同筛选条件共用同一次读取，旧版本的慢查询也不会覆盖新版本。
    const data = readSnapshot().catch((error) => {
      if (snapshot?.data === data) snapshot = undefined;
      throw error;
    });
    snapshot = { revision, data };
  }
  return snapshot.data;
}

export async function loadStatus(group: string | null, model: string | null): Promise<{ body: StatusResponse; etag: string }> {
  const { providers: all, pollIntervalSeconds, cache } = await currentSnapshot();
  const key = JSON.stringify([group, model]);
  const cached = cache.get(key);
  if (cached) return { body: JSON.parse(cached.body) as StatusResponse, etag: cached.etag };

  const providers = all.filter((row) => (!group || row.group === group) && (!model || row.model === model));
  const body: StatusResponse = {
    providers,
    summary: summarizeProviders(providers),
    metadata: {
      generatedAt: new Date().toISOString(),
      pollIntervalMs: pollIntervalSeconds * 1000,
      pollIntervalLabel: pollIntervalLabel(pollIntervalSeconds),
      filters: { group, model },
    },
  };
  const encoded = JSON.stringify(body);
  const etag = etagOf(encoded);
  cache.set(key, { body: encoded, etag });
  if (cache.size > 32) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return { body, etag };
}
