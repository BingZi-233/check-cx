const PING_TIMEOUT_MS = 8_000;

async function tryPing(url: string, method: "HEAD" | "GET"): Promise<number | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
  const startedAt = Date.now();
  try {
    await fetch(url, {
      method,
      redirect: "manual",
      headers: { "User-Agent": "check-cx/ping" },
      signal: controller.signal,
    });
    return Date.now() - startedAt;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function measureEndpointPing(endpoint: string): Promise<number | null> {
  try {
    const url = new URL(endpoint);
    const origin = `${url.protocol}//${url.host}`;
    return (await tryPing(origin, "HEAD")) ?? (await tryPing(origin, "GET"));
  } catch {
    return null;
  }
}
