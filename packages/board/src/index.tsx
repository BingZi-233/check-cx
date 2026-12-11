import { LiveRefresh } from "./live.tsx";
import { groupKey, groupLabel, Notices, OfficialBanners, ProviderTable, Shell, Tags, type BoardGroup, type BoardNotice, type BoardRow } from "./ui.tsx";
import type { OfficialStatus } from "@check-cx/domain";

export { LiveRefresh };
export type { BoardGroup, BoardNotice, BoardRow };

export function BoardHome({
  rows,
  groups,
  notices,
  official,
  period,
}: {
  rows: BoardRow[];
  groups: BoardGroup[];
  notices: BoardNotice[];
  official: Record<string, OfficialStatus>;
  period: "7d" | "15d" | "30d";
}) {
  const meta = new Map(groups.map((group) => [group.groupName, group]));
  const grouped = new Map<string, BoardRow[]>();
  for (const row of rows) {
    const key = groupKey(row.groupName);
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }
  return (
    <Shell title="模型服务状态" period={period}>
      <LiveRefresh />
      <Notices notices={notices} />
      <OfficialBanners official={official} />
      <div className="space-y-8">
        {[...grouped.entries()].map(([key, list]) => {
          const info = meta.get(key);
          return (
            <section key={key}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <div>
                  <a href={`/group/${encodeURIComponent(key)}?trendPeriod=${period}`} className="text-lg font-medium">
                    {groupLabel(key === "__ungrouped__" ? null : key)}
                  </a>
                  {info?.websiteUrl ? (
                    <a href={info.websiteUrl} className="ml-2 text-sm text-zinc-500">{info.websiteUrl}</a>
                  ) : null}
                </div>
                {info ? <Tags tags={info.tags} /> : null}
              </div>
              <ProviderTable rows={list} period={period} />
            </section>
          );
        })}
      </div>
    </Shell>
  );
}

export function GroupBoard({
  title,
  rows,
  tags,
  websiteUrl,
  notices,
  official,
  period,
}: {
  title: string;
  rows: BoardRow[];
  tags: string;
  websiteUrl?: string | null;
  notices: BoardNotice[];
  official: Record<string, OfficialStatus>;
  period: "7d" | "15d" | "30d";
}) {
  return (
    <Shell title={title} period={period}>
      <LiveRefresh />
      <Notices notices={notices} />
      <OfficialBanners official={official} />
      <div className="mb-3 flex items-center justify-between">
        {websiteUrl ? <a href={websiteUrl} className="text-sm text-zinc-500">{websiteUrl}</a> : <span />}
        <Tags tags={tags} />
      </div>
      <ProviderTable rows={rows} period={period} withTimeline />
    </Shell>
  );
}
