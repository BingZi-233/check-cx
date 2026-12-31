import { listProviderModels, runCheck } from "@check-cx/checker";
import {
  approveApplication, findApplicationByUserId, rejectApplication, savePendingApplication,
} from "@check-cx/db";
import {
  canonicalApiStyle, isApiStyleFor, isProviderType, normalizeBaseURL, normalizeRequestQuery, parsePublicHttpUrl, probePassed,
  type Actor, type ApiStyle, type ProviderType, type ResolvedCheckTarget,
} from "@check-cx/domain";

export interface Applicant {
  id: string;
  email: string;
  name: string;
  image: string | null;
}

function text(form: FormData, key: string): string { return String(form.get(key) ?? "").trim(); }

function parseApplyFields(form: FormData, existingKey: string | null) {
  const groupName = text(form, "groupName");
  if (!groupName) throw new Error("请填写名称");
  const subgroup = text(form, "subgroup") || null;
  const websiteRaw = text(form, "websiteUrl");
  const websiteUrl = websiteRaw ? parsePublicHttpUrl(websiteRaw, "官网") : null;
  const type = text(form, "type");
  if (!isProviderType(type)) throw new Error("提供商类型无效");
  const apiStyleRaw = text(form, "apiStyle");
  if (!isApiStyleFor(type, apiStyleRaw)) throw new Error("接口与提供商类型不匹配");
  const apiStyle = canonicalApiStyle(type, apiStyleRaw);
  if (!apiStyle) throw new Error("接口与提供商类型不匹配");
  const endpoint = normalizeBaseURL(type, text(form, "endpoint"), apiStyle);
  const requestQuery = normalizeRequestQuery(text(form, "requestQuery") || null);
  const typedKey = text(form, "apiKey");
  const apiKey = typedKey || existingKey || "";
  if (!apiKey) throw new Error("请填写 API key");
  const model = text(form, "model");
  if (!model) throw new Error("请填写要探测的模型");
  return { groupName, subgroup, websiteUrl, type, apiStyle, endpoint, requestQuery, apiKey, model };
}

export async function listApplicantModels(applicant: Applicant, input: {
  type?: unknown; apiStyle?: unknown; baseURL?: unknown; requestQuery?: unknown; apiKey?: unknown;
}): Promise<string[]> {
  if (!applicant.id) throw new Error("请先登录 GitHub");
  const current = await findApplicationByUserId(applicant.id);
  const type = String(input.type ?? "").trim();
  const apiStyle = String(input.apiStyle ?? "").trim();
  const baseURL = String(input.baseURL ?? "").trim();
  const requestQuery = input.requestQuery == null ? null : String(input.requestQuery).trim();
  const apiKey = String(input.apiKey ?? "").trim() || current?.apiKey || "";
  if (!isProviderType(type)) throw new Error("提供商类型无效");
  if (!isApiStyleFor(type, apiStyle)) throw new Error("接口与提供商类型不匹配");
  if (!apiKey) throw new Error("请填写 API key");
  return listProviderModels({ type, apiStyle, baseURL, requestQuery, apiKey });
}

export async function submitListingApplication(applicant: Applicant, form: FormData): Promise<void> {
  const current = await findApplicationByUserId(applicant.id);
  const parsed = parseApplyFields(form, current?.apiKey ?? null);
  const target: ResolvedCheckTarget = {
    id: current?.id ?? applicant.id, name: `${parsed.groupName} / ${parsed.model}`, type: parsed.type, model: parsed.model,
    endpoint: parsed.endpoint, requestQuery: parsed.requestQuery, apiStyle: parsed.apiStyle as ApiStyle, apiKey: parsed.apiKey,
    groupName: parsed.groupName, subgroup: parsed.subgroup, isMaintenance: false, requestHeaders: null, metadata: null,
  };
  const outcome = await runCheck(target);
  if (!probePassed(outcome.status)) throw new Error(outcome.message || "探测失败，接口没有完成真实请求");
  await savePendingApplication({
    authUserId: applicant.id, githubEmail: applicant.email, githubName: applicant.name, githubImage: applicant.image,
    ...parsed, type: parsed.type as ProviderType, probeStatus: outcome.status, probeMessage: outcome.message,
  });
}

export async function reviewListingApplication(actor: Actor, form: FormData): Promise<void> {
  if (actor.role !== "admin") throw new Error("需要管理员权限");
  const op = text(form, "op");
  const id = text(form, "id");
  if (!id) throw new Error("申请不存在");
  if (op === "approve-application") return approveApplication(id);
  if (op === "reject-application") return rejectApplication(id);
  throw new Error("不能执行这个操作");
}
