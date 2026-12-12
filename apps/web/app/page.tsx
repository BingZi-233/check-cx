import { BoardHome, type BoardRow } from "@/components/status/board";
import { getRuntimeSettings, listActiveNotifications, listBoardSnapshots, listGroups, listOfficialStatuses } from "@check-cx/db";
import { readSite } from "@/lib/site";

export const dynamic = "force-dynamic";

function periodOf(value: string | undefined): "7d" | "15d" | "30d" {
  return value === "15d" || value === "30d" ? value : "7d";
}

export default async function Page({ searchParams }: { searchParams: Promise<{ trendPeriod?: string }> }) {
  const params = await searchParams;
  const [rows, groups, notices, official, settings, site] = await Promise.all([
    listBoardSnapshots(),
    listGroups(),
    listActiveNotifications(),
    listOfficialStatuses(),
    getRuntimeSettings(),
    readSite(),
  ]);
  const boardRows: BoardRow[] = rows.map((row) => ({
    configId: row.configId,
    name: row.name,
    type: row.type,
    model: row.model,
    groupName: row.groupName,
    endpoint: row.endpoint,
    isMaintenance: row.isMaintenance,
    latest: row.latest,
    statistics: row.statistics,
    availability: row.availability,
    intelligence: row.intelligence,
  }));
  return (
    <BoardHome
      rows={boardRows}
      groups={groups.map((group) => ({ groupName: group.groupName, websiteUrl: group.websiteUrl, tags: group.tags }))}
      notices={notices.map((notice) => ({ id: notice.id, message: notice.message, level: notice.level }))}
      official={official}
      period={periodOf(params.trendPeriod)}
      pollIntervalSeconds={settings.pollIntervalSeconds}
      brand={site.brand}
    />
  );
}
