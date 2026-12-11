import type { OfficialStatus } from "@check-cx/domain";
import { getDb } from "./client.ts";
import { officialStatus } from "./schema.ts";

export async function listOfficialStatuses(): Promise<Record<string, OfficialStatus>> {
  const rows = await getDb().select().from(officialStatus);
  const result: Record<string, OfficialStatus> = {};
  for (const row of rows) {
    result[row.provider] = {
      status: row.status as OfficialStatus["status"],
      message: row.message,
      checkedAt: row.checkedAt.toISOString(),
    };
  }
  return result;
}

export async function saveOfficialStatus(provider: "openai" | "anthropic", value: OfficialStatus): Promise<void> {
  await getDb()
    .insert(officialStatus)
    .values({
      provider,
      status: value.status,
      message: value.message,
      checkedAt: new Date(value.checkedAt),
    })
    .onConflictDoUpdate({
      target: officialStatus.provider,
      set: {
        status: value.status,
        message: value.message,
        checkedAt: new Date(value.checkedAt),
      },
    });
}
