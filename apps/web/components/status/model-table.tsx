import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AvailabilityMeter, LatencyMeter, StatusMark } from "@/components/status/meters";
import { availabilityOf, rowDomId, statusOf } from "@/components/status/readout";
import type { BoardRow, TrendPeriod } from "@/components/status/types";

function CellLabel({ children }: { children: string }) {
  return <span className="scale-label block text-muted-foreground md:hidden">{children}</span>;
}

export function ModelTable({ rows, period, namePrefix }: { rows: BoardRow[]; period: TrendPeriod; namePrefix?: string | null }) {
  if (rows.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>这个分组还没有模型</EmptyTitle>
          <EmptyDescription>把连接放进这个分组后，每个模型的应答会记在这里。</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const prefix = namePrefix ? `${namePrefix} ` : null;

  return (
    <Table className="recorder-table table-fixed text-sm">
      <TableCaption className="sr-only">模型检测结果</TableCaption>
      <colgroup>
        <col className="w-24" />
        <col />
        <col className="w-[23%]" />
        <col className="w-32 lg:w-40" />
        <col className="w-48" />
      </colgroup>
      <TableHeader>
        <TableRow>
          <TableHead className="scale-label font-normal text-muted-foreground">状态</TableHead>
          <TableHead className="scale-label font-normal text-muted-foreground">名称</TableHead>
          <TableHead className="scale-label font-normal text-muted-foreground">模型</TableHead>
          <TableHead className="scale-label font-normal text-muted-foreground">可用性</TableHead>
          <TableHead className="scale-label font-normal text-muted-foreground">延迟</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const status = statusOf(row);
          const desktopName = prefix && row.name.startsWith(prefix)
            ? row.name.slice(prefix.length).replace(/^\/ /, "") || row.name
            : row.name;
          return (
            <TableRow key={row.configId} id={rowDomId(row.configId)} tabIndex={-1} className="recorder-target">
              <TableCell className="whitespace-normal">
                <StatusMark status={status} />
              </TableCell>
              <TableCell className="max-md:flex-col max-md:items-start! whitespace-normal">
                <span className="block max-w-full font-medium max-md:break-all md:truncate" title={row.name}>
                  <span className="md:hidden">{row.name}</span>
                  <span className="hidden md:inline">{desktopName}</span>
                </span>
                <span className="mt-0.5 block break-all font-mono text-xs text-muted-foreground">{row.type}{row.subgroup && ` · ${row.subgroup}`}</span>
                <span className="mt-0.5 block font-mono text-[0.8125rem] break-all text-muted-foreground md:hidden">{row.model}</span>
              </TableCell>
              <TableCell className="recorder-omit font-mono text-[0.8125rem] break-all whitespace-normal">{row.model}</TableCell>
              <TableCell className="whitespace-normal">
                <CellLabel>可用性</CellLabel>
                <AvailabilityMeter value={availabilityOf(row, period)} />
              </TableCell>
              <TableCell className="whitespace-normal">
                <CellLabel>延迟</CellLabel>
                <LatencyMeter ms={row.latest?.latencyMs ?? null} status={status} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
