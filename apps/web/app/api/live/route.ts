import { readRevision } from "@check-cx/db";
import { createLiveFeed } from "@/lib/live-feed";
import { readSite } from "@/lib/site";

export const dynamic = "force-dynamic";

const feed = createLiveFeed(readRevision);
let readingSite: ReturnType<typeof readSite> | undefined;

function unavailable(retryAfter: string) {
  return new Response(null, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": retryAfter } });
}

export async function GET(request: Request) {
  if (feed.full) return unavailable("10");
  readingSite ??= readSite().finally(() => {
    readingSite = undefined;
  });
  const site = await readingSite;
  if (site.maintenanceEnabled) return unavailable("300");
  const stream = feed.subscribe(request.signal);
  if (!stream) return unavailable("10");
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    },
  });
}
