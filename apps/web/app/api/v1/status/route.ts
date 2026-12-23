import { siteMaintenanceMessage } from "@check-cx/domain";
import { loadStatus } from "@check-cx/status-api";
import { NextResponse } from "next/server";
import { readSite } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const site = await readSite();
  if (site.maintenanceEnabled) {
    return NextResponse.json(
      { maintenance: true, message: siteMaintenanceMessage(site.maintenanceMessage) },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "300" } },
    );
  }
  const url = new URL(request.url);
  const group = url.searchParams.get("group");
  const model = url.searchParams.get("model");
  const { body, etag } = await loadStatus(group, model);
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag } });
  }
  const response = NextResponse.json(body);
  response.headers.set("ETag", etag);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
