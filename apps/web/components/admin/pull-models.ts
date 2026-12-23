"use client";

export async function pullProviderModels(input: {
  type: string;
  apiStyle: string;
  baseURL: string;
  requestQuery?: string;
  apiKey: string;
  connectionId?: string;
}): Promise<string[]> {
  let response: Response;
  try {
    response = await fetch("/api/admin/models", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: input.type,
        apiStyle: input.apiStyle,
        baseURL: input.baseURL,
        requestQuery: input.requestQuery ?? "",
        apiKey: input.apiKey,
        connectionId: input.connectionId || undefined,
      }),
    });
  } catch {
    throw new Error("拉取模型失败");
  }
  const payload = (await response.json().catch(() => null)) as { models?: unknown; error?: unknown } | null;
  if (!response.ok || !payload || !Array.isArray(payload.models) || payload.models.some((item) => typeof item !== "string")) {
    throw new Error(payload && typeof payload.error === "string" ? payload.error : "拉取模型失败");
  }
  return payload.models;
}
