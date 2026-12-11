import { getRuntimeSettings, listStatusSnapshots, readRevision } from "@check-cx/db";
import {
  pollIntervalLabel,
  presentPoint,
  summarizeProviders,
  type ProviderStatus,
  type StatusResponse,
  type TimelinePoint,
} from "@check-cx/domain";

interface CacheEntry {
  revision: string;
  body: string;
  etag: string;
}

const cache = new Map<string, CacheEntry>();

function etagOf(body: string): string {
  let hash = 5381;
  for (let index = 0; index < body.length; index += 1) {
    hash = ((hash << 5) + hash) ^ body.charCodeAt(index);
  }
  return `"${(hash >>> 0).toString(16)}"`;
}

export async function loadStatus(group: string | null, model: string | null): Promise<{ body: StatusResponse; etag: string }> {
  const revision = await readRevision();
  const key = `${revision}:${group ?? ""}:${model ?? ""}`;
  const cached = cache.get(key);
  if (cached) return { body: JSON.parse(cached.body) as StatusResponse, etag: cached.etag };

  const [rows, settings] = await Promise.all([listStatusSnapshots(), getRuntimeSettings()]);
  const providers: ProviderStatus[] = [];
  for (const row of rows) {
    if (group && row.groupName !== group) continue;
    if (model && row.model !== model) continue;
    const timeline = (row.timeline ?? []).map((point) => presentPoint(point, row.isMaintenance));
    const latest = row.latest ? presentPoint(row.latest as TimelinePoint, row.isMaintenance) : null;
    providers.push({
      id: row.configId,
      name: row.name,
      type: row.type,
      model: row.model,
      group: row.groupName,
      endpoint: row.endpoint,
      latest,
      statistics: row.statistics,
      timeline,
    });
  }
  const body: StatusResponse = {
    providers,
    summary: summarizeProviders(providers),
    metadata: {
      generatedAt: new Date().toISOString(),
      pollIntervalMs: settings.pollIntervalSeconds * 1000,
      pollIntervalLabel: pollIntervalLabel(settings.pollIntervalSeconds),
      filters: { group, model },
    },
  };
  const encoded = JSON.stringify(body);
  const etag = etagOf(encoded);
  cache.set(key, { revision, body: encoded, etag });
  if (cache.size > 32) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return { body, etag };
}
