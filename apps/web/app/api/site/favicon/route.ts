import { siteImageResponse } from "@/lib/site-image";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return siteImageResponse(request, "favicon");
}
