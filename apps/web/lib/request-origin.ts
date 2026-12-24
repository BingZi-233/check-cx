function httpOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
  } catch {
    return null;
  }
  return null;
}

export function requestOrigin(request: Request): string {
  const configured = process.env.BETTER_AUTH_URL;
  return (configured && httpOrigin(configured)) || new URL(request.url).origin;
}

export function isSameOriginRequest(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return false;
  const trusted = requestOrigin(request);
  for (const name of ["origin", "referer"]) {
    const value = request.headers.get(name);
    if (value !== null && httpOrigin(value) !== trusted) return false;
  }
  return true;
}
