"use client";

import Link from "next/link";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const PERIODS = [
  ["7d", "7天"],
  ["15d", "15天"],
  ["30d", "30天"],
] as const;

export function PeriodSwitch({ period }: { period: "7d" | "15d" | "30d" }) {
  return (
    <ToggleGroup type="single" value={period} variant="outline" size="sm" spacing={0} aria-label="统计区间" className="period-switch">
      {PERIODS.map(([value, label]) => (
        <ToggleGroupItem key={value} value={value} asChild>
          <Link href={`?trendPeriod=${value}`}>{label}</Link>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
