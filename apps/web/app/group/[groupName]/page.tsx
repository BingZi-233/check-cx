import { GroupBoard, type BoardRow } from "@/components/status/board";
import { getRuntimeSettings, listActiveNotifications, listGroupTimeline, listGroups, listOfficialStatuses } from "@check-cx/db";
import { readSite } from "@/lib/site";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

function periodOf(value: string | undefined): "7d" | "15d" | "30d" {
  return value === "15d" || value === "30d" ? value : "7d";
}

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupName: string }>;
  searchParams: Promise<{ trendPeriod?: string }>;
}) {
  const [{ groupName }, query] = await Promise.all([params, searchParams]);
  const decoded = groupName.trim();
  if (!decoded) notFound();
  const group = decoded === "__ungrouped__" ? null : decoded.replace(/^~(?=~|__ungrouped__$|\.{1,2}$)/, "");
  const [rows, groups, notices, official, settings, site] = await Promise.all([
    listGroupTimeline(group),
    listGroups(),
    listActiveNotifications(),
    listOfficialStatuses(),
    getRuntimeSettings(),
    readSite(),
  ]);
  const info = groups.find((item) => item.groupName.trim() === group);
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
    timeline: row.timeline,
  }));
  return (
    <GroupBoard
      title={group ?? "未分组"}
      rows={boardRows}
      tags={info?.tags ?? ""}
      websiteUrl={info?.websiteUrl}
      notices={notices.map((notice) => ({ id: notice.id, message: notice.message, level: notice.level }))}
      official={official}
      period={periodOf(query.trendPeriod)}
      pollIntervalSeconds={settings.pollIntervalSeconds}
      brand={site.brand}
    />
  );
}
