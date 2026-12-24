import { parseProviderURL } from "@check-cx/domain";
import { ProviderAddressError, providerFetch } from "./provider-fetch.ts";

const PING_TIMEOUT_MS = 8_000;

async function tryPing(url: string, method: "HEAD" | "GET"): Promise<number | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
  const startedAt = Date.now();
  try {
    const response = await providerFetch(url, {
      method,
      redirect: "manual",
      headers: { "User-Agent": "check-cx/ping" },
      signal: controller.signal,
    });
    const latency = Date.now() - startedAt;
    await response.body?.cancel();
    return latency;
  } catch (error) {
    if (error instanceof ProviderAddressError) throw error;
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function measureEndpointPing(endpoint: string): Promise<number | null> {
  const { origin } = parseProviderURL(endpoint);
  return (await tryPing(origin, "HEAD")) ?? (await tryPing(origin, "GET"));
}
