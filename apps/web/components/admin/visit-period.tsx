"use client";

import Link from "next/link";
import type { VisitPeriod } from "@check-cx/domain";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const PERIODS = [
  ["7d", "7 天"],
  ["30d", "30 天"],
  ["90d", "90 天"],
  ["180d", "半年"],
] as const satisfies readonly (readonly [VisitPeriod, string])[];

export function VisitPeriodSwitch({ period }: { period: VisitPeriod }) {
  return (
    <ToggleGroup type="single" value={period} variant="outline" size="sm" spacing={0} aria-label="统计区间" className="period-switch">
      {PERIODS.map(([value, label]) => (
        <ToggleGroupItem key={value} value={value} asChild>
          <Link href={`/admin/visits?visitPeriod=${value}`}>{label}</Link>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
