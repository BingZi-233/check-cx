import { BoardPage } from "@/components/status/board-page";

export const dynamic = "force-dynamic";

export default function GroupsPage({ searchParams }: { searchParams: Promise<{ trendPeriod?: string }> }) {
  return <BoardPage searchParams={searchParams} overview />;
}
