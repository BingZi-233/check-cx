import { listProviderModels } from "@check-cx/checker";
import { listConnections } from "@check-cx/db";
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
  const type = String(input.type ?? "").trim();
  const apiStyle = String(input.apiStyle ?? "").trim();
  const baseURL = String(input.baseURL ?? "").trim();
  const requestQuery = input.requestQuery === undefined ? undefined : String(input.requestQuery ?? "").trim();
  let apiKey = String(input.apiKey ?? "").trim();
  const connectionId = String(input.connectionId ?? "").trim();
  if (!isProviderType(type)) throw new Error("提供商类型无效");
  if (!isApiStyleFor(type, apiStyle)) throw new Error("接口与提供商类型不匹配");
  if (!apiKey) {
    if (!connectionId) throw new Error("请填写 API key");
    const connections = await listConnections();
    const current = connections.find((item) => item.id === connectionId);
    if (!current || !canManageGroup(actor, current.groupName)) throw new Error("无权使用该连接");
    apiKey = current.apiKey;
  }
  if (!apiKey) throw new Error("请填写 API key");
  return listProviderModels({ type, apiStyle, baseURL, requestQuery, apiKey });
}
