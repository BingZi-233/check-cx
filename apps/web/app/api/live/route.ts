import { readRevision } from "@check-cx/db";
import { readSite } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function GET() {
  const site = await readSite();
  if (site.maintenanceEnabled) {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "300" } });
  }
  let last = await readRevision();
  let timer: ReturnType<typeof setInterval> | undefined;
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      timer = setInterval(() => {
        void readRevision()
          .then((next) => {
            if (next === last) return;
            last = next;
            controller.enqueue(encoder.encode(`data: ${next}\n\n`));
          })
          .catch(() => undefined);
      }, 3000);
    },
    cancel() {
      if (timer) clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    },
  });
}
