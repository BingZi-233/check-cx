import type { AvailabilityStat, IntelligenceStat, TimelinePoint } from "@check-cx/domain";

export type TrendPeriod = "7d" | "15d" | "30d";

export interface BoardRow {
  configId: string;
  name: string;
  type: string;
  model: string;
  groupName: string | null;
  endpoint: string;
  isMaintenance: boolean;
  latest: TimelinePoint | null;
  statistics: { successRate: number; avgLatencyMs: number | null };
  availability: AvailabilityStat[];
  intelligence: IntelligenceStat | null;
  timeline?: TimelinePoint[];
}

export interface BoardGroup {
  groupName: string;
  websiteUrl?: string | null;
  tags: string;
}

export interface BoardNotice {
  id: string;
  message: string;
  level: string;
}
