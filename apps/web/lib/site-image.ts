import { readSiteAsset } from "@check-cx/db";
import { siteImageTypesMatch, sniffSiteImage } from "@check-cx/domain";

const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

function etagMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  return header.split(",").some((part) => {
    const value = part.trim();
    return value === etag || value === `W/${etag}`;
  });
}

export async function siteImageResponse(request: Request, kind: "logo" | "favicon"): Promise<Response> {
  const asset = await readSiteAsset(kind);
  if (!asset) return new Response(null, { status: 404 });
  const bytes = new Uint8Array(asset.data);
  const sniffed = sniffSiteImage(bytes);
  if (!sniffed || !siteImageTypesMatch(asset.mime, sniffed)) return new Response(null, { status: 404 });
  const etag = `"${asset.updatedAt.getTime()}"`;
  const headers = new Headers({
    "Content-Type": sniffed,
    "Content-Length": String(bytes.byteLength),
    ETag: etag,
    "Cache-Control": "public, max-age=86400",
    "X-Content-Type-Options": "nosniff",
  });
  if (sniffed === "image/svg+xml") {
    headers.set("Content-Security-Policy", SVG_CSP);
  }
  if (etagMatches(request.headers.get("if-none-match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(bytes, { status: 200, headers });
}
