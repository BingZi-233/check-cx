export interface TemplateBundleItem {
  id?: string;
  name: string;
  type: string;
  requestHeader: Record<string, string> | null;
  metadata: Record<string, unknown> | null;
  /** 要挂上该模板的模型名。缺省时导入仍用 metadata.model，兼容旧导出。 */
  models?: string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function recordOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isTemplateType(value: string): boolean {
  return value === "openai" || value === "gemini" || value === "anthropic";
}

function headerRecord(value: unknown): Record<string, string> | null {
  if (value == null) return null;
  const record = recordOf(value);
  if (!record) throw new Error("模板包格式无效");
  const headers: Record<string, string> = {};
  for (const [key, item] of Object.entries(record)) {
    const name = key.trim();
    if (!name || typeof item !== "string") throw new Error("模板包格式无效");
    headers[name] = item;
  }
  return headers;
}

function metadataRecord(value: unknown): Record<string, unknown> | null {
  if (value == null) return null;
  const record = recordOf(value);
  if (!record) throw new Error("模板包格式无效");
  return record;
}

function modelSlug(metadata: Record<string, unknown> | null): string {
  if (!metadata || typeof metadata.model !== "string") return "";
  return metadata.model.trim();
}

function modelNames(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("模板包格式无效");
  const seen = new Set<string>();
  const names: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") throw new Error("模板包格式无效");
    const name = item.trim();
    if (!name) throw new Error("模板包格式无效");
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

function normalizedModelNames(models: string[] | undefined): string[] {
  return [...new Set((models ?? []).map((name) => name.trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

/** 读出可整份写回的模板包。按 id、模型名、名称加类型覆盖，不合并 metadata。 */
export function templatesFromBundle(payload: unknown): TemplateBundleItem[] {
  const root = recordOf(payload);
  if (!root || root.version !== 1 || !Array.isArray(root.templates)) throw new Error("模板包格式无效");
  if (root.templates.length === 0) throw new Error("文件里没有模板");
  const seen = new Set<string>();
  const take = (key: string) => {
    if (seen.has(key)) throw new Error("模板包里有重复的模板");
    seen.add(key);
  };
  const result: TemplateBundleItem[] = [];
  for (const item of root.templates) {
    const record = recordOf(item);
    if (!record) throw new Error("模板包格式无效");
    const name = typeof record.name === "string" ? record.name.trim().toLowerCase() : "";
    const type = typeof record.type === "string" ? record.type.trim() : "";
    if (!name || !isTemplateType(type)) throw new Error("模板包格式无效");
    let id: string | undefined;
    if (record.id != null) {
      if (typeof record.id !== "string" || !UUID.test(record.id)) throw new Error("模板包格式无效");
      id = record.id.toLowerCase();
      take(`id\0${id}`);
    }
    const requestHeader = headerRecord(record.requestHeader ?? null);
    const metadata = metadataRecord(record.metadata ?? null);
    const model = modelSlug(metadata);
    if (model) take(`model\0${type}\0${model}`);
    take(`name\0${type}\0${name}`);
    const models = Object.hasOwn(record, "models") ? modelNames(record.models) : undefined;
    result.push({ ...(id ? { id } : {}), name, type, requestHeader, metadata, ...(models !== undefined ? { models } : {}) });
  }
  return result;
}

export function templateBundle(templates: TemplateBundleItem[]): { version: 1; templates: TemplateBundleItem[] } {
  return {
    version: 1,
    templates: templates.map((template) => ({
      ...(template.id ? { id: template.id } : {}),
      name: template.name.trim().toLowerCase(),
      type: template.type,
      requestHeader: template.requestHeader,
      metadata: template.metadata,
      models: normalizedModelNames(template.models),
    })),
  };
}
