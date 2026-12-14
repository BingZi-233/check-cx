import { API_STYLES, isProviderType, type ProviderType } from "@check-cx/domain";

export const ADMIN_SECTIONS = [
  {
    id: "configs",
    label: "连接",
    description: "一条连接是一个地址和密钥。勾选的每个模型单独检测，也可以各自选择请求模板。",
    create: "新建连接",
    createTitle: "新建连接",
    createDescription: "拉取模型并勾选要检测的模型。取消勾选会删除该模型的历史。",
    saveOp: "save-connection",
  },
  {
    id: "templates",
    label: "模板",
    description: "请求头和 metadata 会合并进选用了该模板的检查。在连接里按模型选用。可以整包导入导出，也可以导入 Codex 导出的模型目录。",
    create: "新建模板",
    createTitle: "新建模板",
    createDescription: "请求头和 metadata 都是 JSON 对象。",
    saveOp: "save-template",
  },
  {
    id: "groups",
    label: "分组",
    description: "公开面板按分组展示，成员只能管理自己的分组。",
    create: "新建分组",
    createTitle: "新建分组",
    createDescription: "分组名要和连接、成员账号上的分组一致。",
    saveOp: "save-group",
  },
  {
    id: "notifications",
    label: "通知",
    description: "显示中的通知会出现在状态面板顶部。",
    create: "新建通知",
    createTitle: "新建通知",
    createDescription: "内容按 Markdown 显示在面板上。",
    saveOp: "save-notification",
  },
  {
    id: "visits",
    label: "访问",
    description: "公开页面的浏览量、来源、地区和设备，数据来自 Cloudflare Web Analytics。已配置的域名会加总。大约可查六个月，超过约 7 天的数字是抽样估计。",
    create: "",
    createTitle: "",
    createDescription: "",
    saveOp: "",
  },
  {
    id: "users",
    label: "用户",
    description: "邮箱需要和 GitHub 账号的主邮箱一致。",
    create: "邀请用户",
    createTitle: "邀请用户",
    createDescription: "保存后，这个邮箱可以用 GitHub 登录管理后台。",
    saveOp: "save-user",
  },
  {
    id: "site",
    label: "网站",
    description: "标题、说明、标志、页脚和主题色。公开面板和管理后台一起用。",
    create: "",
    createTitle: "",
    createDescription: "",
    saveOp: "save-site",
  },
  {
    id: "settings",
    label: "运行设置",
    description: "检查间隔、并发、保留时间，以及 Cloudflare 访问统计。保存后以这里的值为准。",
    create: "",
    createTitle: "",
    createDescription: "",
    saveOp: "save-settings",
  },
] as const;

export type AdminSectionId = (typeof ADMIN_SECTIONS)[number]["id"];

export function isAdminSection(value: string): value is AdminSectionId {
  return ADMIN_SECTIONS.some((item) => item.id === value);
}

export function sectionMeta(value: string) {
  return ADMIN_SECTIONS.find((item) => item.id === value) ?? ADMIN_SECTIONS[0];
}

const STYLE_LABEL: Record<string, string> = {
  "openai:chat": "Chat",
  "openai:responses": "Responses",
  "anthropic:native": "Messages",
  "gemini:native": "原生",
  "gemini:chat": "OpenAI 兼容",
};

export function apiStyleLabel(type: string, style: string): string {
  return STYLE_LABEL[`${type}:${style}`] ?? style;
}

export function apiStyleOptions(type: string): readonly (readonly [string, string])[] {
  const provider: ProviderType = isProviderType(type) ? type : "openai";
  return API_STYLES[provider].map((style) => [style, apiStyleLabel(provider, style)] as const);
}

export const PROVIDERS = [
  ["openai", "openai"],
  ["anthropic", "anthropic"],
  ["gemini", "gemini"],
] as const;

export const LEVELS = [
  ["info", "提示"],
  ["warning", "注意"],
  ["error", "故障"],
] as const;

export const ROLES = [
  ["member", "成员"],
  ["admin", "管理员"],
] as const;

export function maskKey(value: string): string {
  if (value.length <= 4) return "••••";
  return `••••${value.slice(-4)}`;
}

export function siteLabel(value: string | null): string {
  if (!value) return "—";
  try {
    return new URL(value).host;
  } catch {
    return value;
  }
}

export function splitTags(value: string): string[] {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function jsonText(value: object | null | undefined): string {
  return JSON.stringify(value ?? {}, null, 2);
}

export function noticeLabel(level: string): string {
  if (level === "error") return "故障";
  if (level === "warning") return "注意";
  return "提示";
}

export function roleLabel(role: string): string {
  return role === "admin" ? "管理员" : "成员";
}

export function readNotice(search: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (key === "saved" || key === "error" || value == null) continue;
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, item);
  }
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return {
    saved: first(search.saved),
    error: first(search.error),
    keep: params.toString(),
  };
}
