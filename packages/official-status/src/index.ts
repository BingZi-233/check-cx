import type { OfficialHealthStatus, OfficialStatus } from "@check-cx/domain";

const TIMEOUT_MS = 15_000;

async function fetchJson(url: string): Promise<{ ok: boolean; status: number; body: unknown; timedOut: boolean }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!response.ok) return { ok: false, status: response.status, body: null, timedOut: false };
    return { ok: true, status: response.status, body: await response.json(), timedOut: false };
  } catch (error) {
    return { ok: false, status: 0, body: null, timedOut: error instanceof Error && error.name === "AbortError" };
  } finally {
    clearTimeout(timeout);
  }
}

function unknown(message: string): OfficialStatus {
  return { status: "unknown", message, checkedAt: new Date().toISOString() };
}

export async function checkOpenAIStatus(): Promise<OfficialStatus> {
  const result = await fetchJson("https://status.openai.com/proxy/status.openai.com");
  if (!result.ok) return unknown(result.timedOut ? "检查超时" : result.status ? `HTTP ${result.status}` : "检查失败");
  const data = result.body as {
    summary?: {
      components?: Array<{ id: string; name: string }>;
      affected_components?: Array<{ component_id: string; status: string }>;
      ongoing_incidents?: Array<{ status: string; affected_components?: Array<{ component_id: string }> }>;
    };
  };
  const summary = data.summary ?? {};
  const affected = summary.affected_components ?? [];
  const incidents = summary.ongoing_incidents ?? [];
  if (affected.length === 0 && incidents.length === 0) {
    return { status: "operational", message: "所有系统正常运行", checkedAt: new Date().toISOString() };
  }
  const names = new Map((summary.components ?? []).map((component) => [component.id, component.name]));
  const ids = new Set<string>();
  let status: OfficialHealthStatus = "degraded";
  const severe = (value: string) => /down|outage|major/.test(value.toLowerCase());
  for (const component of affected) {
    ids.add(component.component_id);
    if (severe(component.status)) status = "down";
  }
  for (const incident of incidents) {
    if (severe(incident.status)) status = "down";
    for (const component of incident.affected_components ?? []) ids.add(component.component_id);
  }
  const label = [...ids].map((id) => names.get(id)).filter(Boolean).join(", ");
  return {
    status,
    message: label ? `${status === "down" ? "故障" : "降级"}: ${label}` : status === "down" ? "官方故障" : "官方降级",
    checkedAt: new Date().toISOString(),
  };
}

export async function checkAnthropicStatus(): Promise<OfficialStatus> {
  const result = await fetchJson("https://status.claude.com/api/v2/summary.json");
  if (!result.ok) return unknown(result.timedOut ? "检查超时" : result.status ? `HTTP ${result.status}` : "检查失败");
  const indicator = ((result.body as { status?: { indicator?: string; description?: string } }).status?.indicator ?? "").toLowerCase();
  const description = (result.body as { status?: { description?: string } }).status?.description ?? "";
  const status: OfficialHealthStatus =
    indicator === "none" ? "operational" : indicator === "minor" ? "degraded" : indicator === "major" || indicator === "critical" ? "down" : "unknown";
  return { status, message: description || "官方状态未知", checkedAt: new Date().toISOString() };
}
