export interface CatalogTemplate {
  name: string;
  model: string;
  metadata: Record<string, unknown>;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isCatalogModel(item: Record<string, unknown>): boolean {
  return typeof item.slug === "string"
    && item.slug.trim().length > 0
    && (typeof item.use_responses_lite === "boolean" || Array.isArray(item.supported_reasoning_levels));
}

/** 从 Codex 导出的模型目录取出可调用模型。推理档位放进模板 metadata，检查时并进请求体。 */
export function templatesFromCatalog(payload: unknown): CatalogTemplate[] {
  const root = recordOf(payload);
  if (!root || !Array.isArray(root.models)) throw new Error("模型目录格式无效");
  const seen = new Set<string>();
  const result: CatalogTemplate[] = [];
  let recognized = 0;
  for (const item of root.models) {
    const record = recordOf(item);
    if (!record || !isCatalogModel(record)) continue;
    recognized += 1;
    if (record.supported_in_api === false || record.visibility === "hide") continue;
    const model = (record.slug as string).trim();
    if (seen.has(model)) continue;
    seen.add(model);
    const display = typeof record.display_name === "string" ? record.display_name.trim() : "";
    const effort = typeof record.default_reasoning_level === "string" ? record.default_reasoning_level.trim().toLowerCase() : "";
    const metadata: Record<string, unknown> = { model };
    if (effort && effort !== "none") metadata.reasoning = { effort };
    result.push({ name: display || model, model, metadata });
  }
  if (recognized === 0) throw new Error("模型目录格式无效");
  return result;
}
