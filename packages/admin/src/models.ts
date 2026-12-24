import { listProviderModels } from "@check-cx/checker";
import { findConnectionById } from "@check-cx/db";
import { canManageGroup, isApiStyleFor, isProviderType, type Actor } from "@check-cx/domain";

export async function fetchModelList(
  actor: Actor,
  input: {
    type?: unknown;
    apiStyle?: unknown;
    baseURL?: unknown;
    requestQuery?: unknown;
    apiKey?: unknown;
    connectionId?: unknown;
  },
): Promise<string[]> {
  const connectionId = String(input.connectionId ?? "").trim();
  const current = connectionId ? await findConnectionById(connectionId) : null;
  if (connectionId && (!current || !canManageGroup(actor, current.groupName))) {
    throw new Error("无权使用该连接");
  }
  const source = current ? { ...current, baseURL: current.endpoint } : input;
  const type = String(source.type ?? "").trim();
  const apiStyle = String(source.apiStyle ?? "").trim();
  const baseURL = String(source.baseURL ?? "").trim();
  const requestQuery = source.requestQuery == null ? source.requestQuery : String(source.requestQuery).trim();
  const apiKey = String(source.apiKey ?? "").trim();
  if (!isProviderType(type)) throw new Error("提供商类型无效");
  if (!isApiStyleFor(type, apiStyle)) throw new Error("接口与提供商类型不匹配");
  if (!apiKey) throw new Error("请填写 API key");
  return listProviderModels({ type, apiStyle, baseURL, requestQuery, apiKey });
}
