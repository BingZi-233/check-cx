import { BoardHome, type BoardRow } from "@/components/status/board";
import { getRuntimeSettings, listActiveNotifications, listBoardSnapshots, listConnectionGroupNames, listGroups, listOfficialStatuses } from "@check-cx/db";
import { readSite } from "@/lib/site";

function periodOf(value: string | undefined): "7d" | "15d" | "30d" {
  return value === "15d" || value === "30d" ? value : "7d";
}

export async function BoardPage({ searchParams, overview = false }: { searchParams: Promise<{ trendPeriod?: string }>; overview?: boolean }) {
  const params = await searchParams;
  const [rows, groups, notices, official, settings, site, names] = await Promise.all([
    listBoardSnapshots(),
    overview ? listGroups() : [],
    listActiveNotifications(),
    listOfficialStatuses(),
    getRuntimeSettings(),
    readSite(),
    overview ? listConnectionGroupNames() : [],
  ]);
  const metadata = new Map<string, { groupName: string; websiteUrl: string | null; tags: string }>();
  for (const groupName of names) metadata.set(groupName, { groupName, websiteUrl: null, tags: "" });
  for (const group of groups) {
    const groupName = group.groupName.trim();
    if (groupName) metadata.set(groupName, { groupName, websiteUrl: group.websiteUrl, tags: group.tags });
  }
  const boardRows: BoardRow[] = rows.map((row) => ({
    configId: row.configId,
    name: row.name,
    type: row.type,
    model: row.model,
    groupName: row.groupName,
    subgroup: row.subgroup,
    endpoint: row.endpoint,
    isMaintenance: row.isMaintenance,
    latest: row.latest,
    statistics: row.statistics,
    availability: row.availability,
  }));
  return (
    <BoardHome
      overview={overview}
      rows={boardRows}
      groups={[...metadata.values()]}
      notices={notices.map((notice) => ({ id: notice.id, message: notice.message, level: notice.level }))}
      official={official}
      period={periodOf(params.trendPeriod)}
      pollIntervalSeconds={settings.pollIntervalSeconds}
      brand={site.brand}
    />
  );
}
